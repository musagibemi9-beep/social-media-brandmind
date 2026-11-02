import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";

export type WorkerHeartbeatKey =
  | "publishing-processor"
  | "analytics-processor"
  | "learning-processor"
  | "account-health-processor";

export async function markWorkerStarted(workerKey: WorkerHeartbeatKey, metadata?: Record<string, unknown>) {
  const admin = createAdminClient();
  const now = new Date().toISOString();
  const { data: existing } = await admin
    .from("operational_heartbeats")
    .select("worker_key,status,last_succeeded_at,last_failed_at,last_error,last_duration_ms,metadata")
    .eq("worker_key", workerKey)
    .maybeSingle();

  const { error } = await admin
    .from("operational_heartbeats")
    .upsert({
      worker_key: workerKey,
      status: existing?.status ?? "ok",
      last_started_at: now,
      last_succeeded_at: existing?.last_succeeded_at ?? null,
      last_failed_at: existing?.last_failed_at ?? null,
      last_error: existing?.last_error ?? null,
      last_duration_ms: existing?.last_duration_ms ?? null,
      metadata: { ...(existing?.metadata ?? {}), ...(metadata ?? {}) },
      updated_at: now,
    }, { onConflict: "worker_key" });

  return !error;
}

export async function markWorkerSucceeded(
  workerKey: WorkerHeartbeatKey,
  startedAtMs: number,
  metadata?: Record<string, unknown>,
) {
  const admin = createAdminClient();
  const now = new Date().toISOString();
  const { error } = await admin
    .from("operational_heartbeats")
    .upsert({
      worker_key: workerKey,
      status: "ok",
      last_succeeded_at: now,
      last_error: null,
      last_duration_ms: Math.max(0, Math.round(Date.now() - startedAtMs)),
      metadata: metadata ?? {},
      updated_at: now,
    }, { onConflict: "worker_key" });

  return !error;
}

export async function markWorkerFailed(
  workerKey: WorkerHeartbeatKey,
  startedAtMs: number,
  errorMessage: string,
  metadata?: Record<string, unknown>,
) {
  const admin = createAdminClient();
  const now = new Date().toISOString();
  const { error } = await admin
    .from("operational_heartbeats")
    .upsert({
      worker_key: workerKey,
      status: "error",
      last_failed_at: now,
      last_error: errorMessage.slice(0, 700),
      last_duration_ms: Math.max(0, Math.round(Date.now() - startedAtMs)),
      metadata: metadata ?? {},
      updated_at: now,
    }, { onConflict: "worker_key" });

  return !error;
}
