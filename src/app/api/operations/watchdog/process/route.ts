import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { evaluateWorkerHeartbeats, type WorkerHeartbeatRow } from "@/lib/operations/health";
import { evaluatePublishingQueueHealth } from "@/lib/operations/publishing-queue-health";
import { recordOperationalEvent, resolveOperationalEvent } from "@/lib/operations/monitoring";
import { getPublishingAuthorizationHealth } from "@/lib/publishing/recovery-guidance";
import { reconcileContentPublishingState } from "@/lib/publishing/reconcile-content-state";
import { UNCONFIRMED_PUBLISHING_MESSAGE } from "@/lib/publishing/uncertain-publish";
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

    // Auto-quarantine orphaned 'publishing' targets (> 15 min) to 'needs_review'
    // without ever retrying or modifying published targets.
    const nowMs = Date.now();
    const STALLED_QUARANTINE_MS = 15 * 60 * 1000;
    let quarantinedCount = 0;
    const effectiveRows = [];
    for (const row of targetRows ?? []) {
      if (row.status === "publishing" && row.updated_at) {
        const startedMs = Date.parse(row.updated_at);
        if (Number.isFinite(startedMs) && nowMs - startedMs > STALLED_QUARANTINE_MS) {
          const quarantineAt = new Date().toISOString();
          const { data: quarantined } = await admin
            .from("content_targets")
            .update({
              status: "needs_review",
              last_error: UNCONFIRMED_PUBLISHING_MESSAGE + " [quarantined after stale publishing]",
              updated_at: quarantineAt,
            })
            .eq("id", row.id)
            .eq("status", "publishing")
            .eq("updated_at", row.updated_at)
            .is("published_at", null)
            .is("provider_post_id", null)
            .select("id")
            .maybeSingle();
          if (quarantined) {
            quarantinedCount += 1;
            await reconcileContentPublishingState(row.content_id).catch(() => undefined);
            effectiveRows.push({ ...row, status: "needs_review", updated_at: quarantineAt });
            continue;
          }
        }
      }
      effectiveRows.push(row);
    }

    const queueIssues = evaluatePublishingQueueHealth(effectiveRows, nowMs);

    const { data: existingQueueAlerts, error: alertsReadError } = await admin
      .from("operational_events")
      .select("dedupe_key,severity,last_seen_at")
      .eq("status", "open")
      .like("dedupe_key", "watchdog-target:%")
      .limit(1000);
    if (alertsReadError) throw alertsReadError;
    const existingAlertByKey = new Map(
      (existingQueueAlerts ?? []).map((item) => [item.dedupe_key as string, item]),
    );

    const issueContentIds = [...new Set(queueIssues.map((item) => item.contentId))];
    const { data: affectedContent, error: contentError } = issueContentIds.length
      ? await admin.from("content_items").select("id,brand_id,title").in("id", issueContentIds)
      : { data: [], error: null };
    if (contentError) throw contentError;
    const contentById = new Map((affectedContent ?? []).map((item) => [item.id, item]));
    const activeIssueKeys = new Set(queueIssues.map((item) => "watchdog-target:" + item.targetId));

    const DAILY_ALERT_REFRESH_MS = 24 * 60 * 60 * 1000;
    for (const item of queueIssues) {
      const dedupeKey = "watchdog-target:" + item.targetId;
      const desiredSeverity = item.kind === "stalled" ? "critical" : "warning";
      const existing = existingAlertByKey.get(dedupeKey);
      // Avoid 288x/day redundant writes for already-quarantined needs_review items
      // while ensuring any legacy critical alert downgrades once cleanly.
      if (
        item.kind === "needs_review" &&
        existing &&
        existing.severity === desiredSeverity &&
        existing.last_seen_at &&
        nowMs - Date.parse(existing.last_seen_at) < DAILY_ALERT_REFRESH_MS
      ) {
        continue;
      }

      const content = contentById.get(item.contentId);
      await recordOperationalEvent({
        dedupeKey,
        category: "publishing",
        severity: desiredSeverity,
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
      for (const alert of existingQueueAlerts ?? []) {
        if (!activeIssueKeys.has(alert.dedupe_key)) {
          await resolveOperationalEvent(alert.dedupe_key);
        }
      }
    }

    // Opportunistically prune OAuth states & candidates expired > 24h ago and fail stuck discovery runs > 30m.
    const cleanupResult = await admin.rpc("arstar_cleanup_stale_auth_and_discovery");
    if (cleanupResult.error) {
      const expiredCutoff = new Date(nowMs - 24 * 60 * 60 * 1000).toISOString();
      await Promise.allSettled([
        admin.from("social_oauth_states").delete().lt("expires_at", expiredCutoff),
        admin.from("social_connection_candidates").delete().lt("expires_at", expiredCutoff).is("selected_at", null),
      ]);
    }

    const unhealthy = workerHealth.filter((worker) => !worker.ok);
    await resolveOperationalEvent("worker:production-watchdog");
    const activeProblems = queueIssues.filter((item) => item.kind === "overdue" || item.kind === "stalled");
    const hasProblems = unhealthy.length > 0 || activeProblems.length > 0;

    await markWorkerSucceeded("production-watchdog", startedAtMs, {
      workersChecked: workerHealth.length,
      unhealthyWorkers: unhealthy.length,
      accountsChecked: (connectedAccounts ?? []).length,
      accountsExpiredMarked: expiredAuthorizationAccounts,
      queueActive: effectiveRows.length,
      queueOverdue: queueIssues.filter((item) => item.kind === "overdue").length,
      queueStalled: queueIssues.filter((item) => item.kind === "stalled").length,
      queueNeedsReview: queueIssues.filter((item) => item.kind === "needs_review").length,
      quarantinedStalled: quarantinedCount,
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
        active: effectiveRows.length,
        overdue: queueIssues.filter((item) => item.kind === "overdue").length,
        stalled: queueIssues.filter((item) => item.kind === "stalled").length,
        needsReview: queueIssues.filter((item) => item.kind === "needs_review").length,
        quarantinedStalled: quarantinedCount,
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
