import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { evaluateWorkerHeartbeats, type WorkerHeartbeatRow } from "@/lib/operations/health";
import { evaluatePublishingQueueHealth } from "@/lib/operations/publishing-queue-health";
import { recordOperationalEvent, resolveOperationalEvent } from "@/lib/operations/monitoring";
import { getPublishingAuthorizationHealth } from "@/lib/publishing/recovery-guidance";
import { markWorkerFailed, markWorkerStarted, markWorkerSucceeded } from "@/lib/operations/worker-heartbeats";

export const runtime = "nodejs";
export const maxDuration = 60;

async function isAuthorizedScheduler(request: Request) {
  const authorization = request.headers.get("authorization") ?? "";
  const cronSecret = process.env.CRON_SECRET;
  if (cronSecret && authorization === `Bearer ${cronSecret}`) return true;

  const candidateToken = authorization.startsWith("Bearer ")
    ? authorization.slice(7).trim()
    : "";
  if (!candidateToken) return false;

  try {
    const client = createAdminClient();
    const { data, error } = await client.rpc("verify_brandmind_watchdog_cron_token", {
      candidate_token: candidateToken,
    });
    return !error && data === true;
  } catch {
    return false;
  }
}

async function processWatchdog(request: Request) {
  if (!(await isAuthorizedScheduler(request))) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const startedAtMs = Date.now();
  await markWorkerStarted("production-watchdog");

  try {
    const admin = createAdminClient();
    const { data: heartbeatRows, error } = await admin
      .from("operational_heartbeats")
      .select("worker_key,status,last_started_at,last_succeeded_at,last_failed_at,last_error,last_duration_ms,metadata,updated_at")
      .order("worker_key");
    if (error) throw error;

    const workerHealth = evaluateWorkerHeartbeats((heartbeatRows ?? []) as WorkerHeartbeatRow[])
      .filter((worker) => worker.key !== "production-watchdog");

    for (const worker of workerHealth) {
      const dedupeKey = `watchdog-worker:${worker.key}`;
      if (worker.ok) {
        await resolveOperationalEvent(dedupeKey);
        continue;
      }

      const summary =
        worker.status === "missing"
          ? `${worker.key} has never reported a successful heartbeat.`
          : worker.status === "stale"
            ? `${worker.key} has not succeeded inside its expected schedule window.`
            : `${worker.key} most recently failed and has not recovered yet.`;

      await recordOperationalEvent({
        dedupeKey,
        category: "scheduler",
        severity: "critical",
        source: "api/operations/watchdog/process",
        summary,
        details: {
          workerKey: worker.key,
          status: worker.status,
          lastSucceededAt: worker.lastSucceededAt,
          ageMs: worker.ageMs,
          maxAgeMs: worker.maxAgeMs,
          lastDurationMs: worker.lastDurationMs,
          lastError: worker.lastError,
          recommendedAction: "Inspect the worker endpoint, cron schedule, and latest operational incident before retrying work.",
        },
      });
    }

    // Keep account connection state honest even when no publishing request has
    // touched the account recently. This prevents an expired token from
    // remaining labeled "connected" until a user manually checks it.
    const { data: connectedAccounts, error: accountError } = await admin
      .from("social_accounts")
      .select("id,brand_id,platform,account_name,username,status,token_expires_at,refresh_token_encrypted,refresh_token_expires_at,metadata")
      .eq("status", "connected")
      .limit(1000);
    if (accountError) throw accountError;

    let expiredAuthorizationAccounts = 0;
    for (const account of connectedAccounts ?? []) {
      const metadata = account.metadata && typeof account.metadata === "object" && !Array.isArray(account.metadata)
        ? account.metadata as Record<string, unknown>
        : null;
      if (metadata?.brandmindArchived === true) continue;

      const authorization = getPublishingAuthorizationHealth({
        accountStatus: account.status,
        tokenExpiresAt: account.token_expires_at,
        hasRefreshToken: Boolean(account.refresh_token_encrypted),
        refreshTokenExpiresAt: account.refresh_token_expires_at,
      });
      const dedupeKey = "account-authorization:" + account.id;

      if (authorization.usable) {
        await resolveOperationalEvent(dedupeKey);
        continue;
      }

      const now = new Date().toISOString();
      const { error: updateAccountError } = await admin
        .from("social_accounts")
        .update({
          status: "expired",
          last_error: authorization.reason,
          updated_at: now,
        })
        .eq("id", account.id)
        .eq("status", "connected");
      if (updateAccountError) throw updateAccountError;

      expiredAuthorizationAccounts += 1;
      await recordOperationalEvent({
        dedupeKey,
        category: "oauth",
        severity: "warning",
        source: "api/operations/watchdog/process",
        summary: authorization.reason ?? "Social account authorization requires reconnection.",
        brandId: account.brand_id,
        socialAccountId: account.id,
        details: {
          platform: account.platform,
          accountName: account.account_name ?? account.username ?? null,
          tokenExpiresAt: account.token_expires_at,
          hasRefreshToken: Boolean(account.refresh_token_encrypted),
          refreshTokenExpiresAt: account.refresh_token_expires_at,
          recommendedAction: "Reconnect this social account before scheduling or retrying publishing.",
        },
      });
    }

    // A healthy cron heartbeat alone does not prove scheduled posts are moving.
    // Inspect active targets without triggering retries or duplicating provider posts.
    const { data: targetRows, error: queueError } = await admin
      .from("content_targets")
      .select("id,content_id,social_account_id,status,scheduled_at,updated_at")
      .in("status", ["queued", "publishing", "needs_review"])
      .order("scheduled_at", { ascending: true, nullsFirst: false })
      .limit(1000);
    if (queueError) throw queueError;
    const queueIssues = evaluatePublishingQueueHealth(targetRows ?? []);

    const issueContentIds = [...new Set(queueIssues.map((item) => item.contentId))];
    const { data: affectedContent, error: contentError } = issueContentIds.length
      ? await admin.from("content_items").select("id,brand_id,title").in("id", issueContentIds)
      : { data: [], error: null };
    if (contentError) throw contentError;
    const contentById = new Map((affectedContent ?? []).map((item) => [item.id, item]));
    const activeIssueKeys = new Set(queueIssues.map((item) => "watchdog-target:" + item.targetId));

    for (const item of queueIssues) {
      const content = contentById.get(item.contentId);
      await recordOperationalEvent({
        dedupeKey: "watchdog-target:" + item.targetId,
        category: "publishing",
        severity: item.kind === "stalled" || item.kind === "needs_review" ? "critical" : "warning",
        source: "api/operations/watchdog/process",
        summary: item.kind === "overdue"
          ? "Scheduled post has remained queued more than 15 minutes after its due time."
          : item.kind === "needs_review"
            ? "Publishing attempt requires manual platform verification before retrying."
            : "Publishing attempt has remained in progress for over 10 minutes.",
        brandId: content?.brand_id ?? null,
        contentId: item.contentId,
        contentTargetId: item.targetId,
        socialAccountId: item.socialAccountId,
        details: {
          postTitle: content?.title ?? null,
          issue: item.kind,
          ageMinutes: Math.floor(item.ageMs / 60000),
          recommendedAction: "Check provider publication status before manually retrying. Do not automatically republish.",
        },
      });
    }

    // Resolve only once a target recovers or leaves the active queue.
    // If the scan hit its limit, an unseen target must not be falsely resolved.
    if ((targetRows ?? []).length < 1000) {
      const { data: openQueueAlerts, error: alertsError } = await admin
        .from("operational_events")
        .select("dedupe_key")
        .eq("status", "open")
        .like("dedupe_key", "watchdog-target:%")
        .limit(1000);
      if (alertsError) throw alertsError;
      for (const alert of openQueueAlerts ?? []) {
        if (!activeIssueKeys.has(alert.dedupe_key)) {
          await resolveOperationalEvent(alert.dedupe_key);
        }
      }
    }

    const unhealthy = workerHealth.filter((worker) => !worker.ok);
    await resolveOperationalEvent("worker:production-watchdog");
    const hasProblems = unhealthy.length > 0 || queueIssues.length > 0;

    await markWorkerSucceeded("production-watchdog", startedAtMs, {
      workersChecked: workerHealth.length,
      unhealthyWorkers: unhealthy.length,
      accountsChecked: (connectedAccounts ?? []).length,
      accountsExpiredMarked: expiredAuthorizationAccounts,
      queueActive: (targetRows ?? []).length,
      queueOverdue: queueIssues.filter((item) => item.kind === "overdue").length,
      queueStalled: queueIssues.filter((item) => item.kind === "stalled").length,
      queueNeedsReview: queueIssues.filter((item) => item.kind === "needs_review").length,
      hasProblems,
    });

    return NextResponse.json({
      ok: !hasProblems,
      checked: workerHealth.length,
      accounts: {
        checked: (connectedAccounts ?? []).length,
        expiredMarked: expiredAuthorizationAccounts,
      },
      queue: {
        active: (targetRows ?? []).length,
        overdue: queueIssues.filter((item) => item.kind === "overdue").length,
        stalled: queueIssues.filter((item) => item.kind === "stalled").length,
        needsReview: queueIssues.filter((item) => item.kind === "needs_review").length,
        truncated: (targetRows ?? []).length === 1000,
      },
      unhealthy: unhealthy.map((worker) => ({
        key: worker.key,
        status: worker.status,
        lastSucceededAt: worker.lastSucceededAt,
        ageMs: worker.ageMs,
        maxAgeMs: worker.maxAgeMs,
        lastError: worker.lastError,
      })),
    }, {
      status: hasProblems ? 503 : 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Production watchdog failed.";
    await markWorkerFailed("production-watchdog", startedAtMs, message);
    await recordOperationalEvent({
      dedupeKey: "worker:production-watchdog",
      category: "system",
      severity: "critical",
      source: "api/operations/watchdog/process",
      summary: message,
    });
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function GET(request: Request) {
  return processWatchdog(request);
}

export async function POST(request: Request) {
  return processWatchdog(request);
}
