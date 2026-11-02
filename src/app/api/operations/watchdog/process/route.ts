import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { evaluateWorkerHeartbeats, type WorkerHeartbeatRow } from "@/lib/operations/health";
import { recordOperationalEvent, resolveOperationalEvent } from "@/lib/operations/monitoring";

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

  try {
    const admin = createAdminClient();
    const { data: heartbeatRows, error } = await admin
      .from("operational_heartbeats")
      .select("worker_key,status,last_started_at,last_succeeded_at,last_failed_at,last_error,last_duration_ms,metadata,updated_at")
      .order("worker_key");
    if (error) throw error;

    const workerHealth = evaluateWorkerHeartbeats((heartbeatRows ?? []) as WorkerHeartbeatRow[]);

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

    const unhealthy = workerHealth.filter((worker) => !worker.ok);
    await resolveOperationalEvent("worker:production-watchdog");

    return NextResponse.json({
      ok: unhealthy.length === 0,
      checked: workerHealth.length,
      unhealthy: unhealthy.map((worker) => ({
        key: worker.key,
        status: worker.status,
        lastSucceededAt: worker.lastSucceededAt,
        ageMs: worker.ageMs,
        maxAgeMs: worker.maxAgeMs,
        lastError: worker.lastError,
      })),
    }, {
      status: unhealthy.length ? 503 : 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Production watchdog failed.";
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
