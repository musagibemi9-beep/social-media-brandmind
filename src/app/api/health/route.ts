import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { evaluateWorkerHeartbeats, incidentsAllowHealthyStatus, type WorkerHeartbeatRow } from "@/lib/operations/health";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type CheckResult = {
  ok: boolean;
  error?: string;
};

async function checkTable(table: string, column = "id"): Promise<CheckResult> {
  try {
    const admin = createAdminClient();
    const { error } = await admin.from(table).select(column, { head: true, count: "exact" }).limit(1);
    if (error) return { ok: false, error: error.message.slice(0, 200) };
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message.slice(0, 200) : "Database check failed.",
    };
  }
}

async function checkSchemaDrift(): Promise<CheckResult> {
  try {
    const admin = createAdminClient();
    const { data, error } = await admin.rpc("brandmind_schema_health");
    if (error) return { ok: false, error: error.message.slice(0, 200) };

    const payload = data && typeof data === "object" && !Array.isArray(data)
      ? data as Record<string, unknown>
      : null;

    return payload?.ok === true
      ? { ok: true }
      : { ok: false, error: "Required production schema objects are missing." };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message.slice(0, 200) : "Schema health check failed.",
    };
  }
}

export async function GET() {
  const startedAt = Date.now();
  const checks = {
    schema: await checkSchemaDrift(),
    brands: await checkTable("brands"),
    content: await checkTable("content_items"),
    socialAccounts: await checkTable("social_accounts"),
    learning: await checkTable("brandmind_learning_profiles", "brand_id"),
    analytics: await checkTable("social_post_metrics"),
    operationalEvents: await checkTable("operational_events"),
  };

  const admin = createAdminClient();
  const { data: heartbeatRows, error: heartbeatError } = await admin
    .from("operational_heartbeats")
    .select("worker_key,status,last_started_at,last_succeeded_at,last_failed_at,last_error,last_duration_ms,metadata,updated_at")
    .order("worker_key");

  const workerHealth = heartbeatError
    ? [{
        key: "heartbeat-storage",
        ok: false,
        status: "error",
        lastSucceededAt: null,
        ageMs: null,
        maxAgeMs: 0,
        lastDurationMs: null,
        lastError: heartbeatError.message.slice(0, 200),
      }]
    : evaluateWorkerHeartbeats((heartbeatRows ?? []) as WorkerHeartbeatRow[]);

  const infrastructureHealthy =
    Object.values(checks).every((check) => check.ok) &&
    workerHealth.every((worker) => worker.ok);
  const { data: incidents, error: incidentsError } = await admin
    .from("operational_events")
    .select("severity,last_seen_at")
    .eq("status", "open")
    .order("last_seen_at", { ascending: false })
    .limit(100);

  const incidentSummary = incidentsError
    ? {
        open: null,
        critical: 0,
        error: 0,
        warning: 0,
        latestAt: null,
        unavailable: true,
      }
    : {
        open: incidents?.length ?? 0,
        critical: (incidents ?? []).filter((item) => item.severity === "critical").length,
        error: (incidents ?? []).filter((item) => item.severity === "error").length,
        warning: (incidents ?? []).filter((item) => item.severity === "warning").length,
        latestAt: incidents?.[0]?.last_seen_at ?? null,
      };

  const healthy = !incidentsError && infrastructureHealthy && incidentsAllowHealthyStatus(incidentSummary);
  const commit = process.env.VERCEL_GIT_COMMIT_SHA ?? process.env.GITHUB_SHA ?? null;

  return NextResponse.json({
    status: healthy ? "healthy" : "degraded",
    service: "brandmind",
    environment: process.env.VERCEL_ENV ?? process.env.NODE_ENV ?? "unknown",
    commit,
    checks: Object.fromEntries(
      Object.entries(checks).map(([name, check]) => [
        name,
        { ok: check.ok },
      ]),
    ),
    workers: workerHealth.map((worker) => ({
      key: worker.key,
      ok: worker.ok,
      status: worker.status,
      lastSucceededAt: worker.lastSucceededAt,
      ageMs: worker.ageMs,
      maxAgeMs: worker.maxAgeMs,
      lastDurationMs: worker.lastDurationMs,
    })),
    incidents: incidentSummary,
    responseTimeMs: Date.now() - startedAt,
    checkedAt: new Date().toISOString(),
  }, {
    status: healthy ? 200 : 503,
    headers: {
      "Cache-Control": "no-store, max-age=0",
    },
  });
}
