export type WorkerHealthRule = {
  key: "publishing-processor" | "analytics-processor" | "learning-processor" | "production-watchdog";
  maxAgeMs: number;
};

export type WorkerHeartbeatRow = {
  worker_key: string;
  status: "ok" | "error";
  last_started_at: string | null;
  last_succeeded_at: string | null;
  last_failed_at: string | null;
  last_error: string | null;
  last_duration_ms: number | null;
  metadata: Record<string, unknown> | null;
  updated_at: string;
};

export const WORKER_HEALTH_RULES: WorkerHealthRule[] = [
  { key: "publishing-processor", maxAgeMs: 5 * 60 * 1000 },
  { key: "learning-processor", maxAgeMs: 2 * 60 * 60 * 1000 },
  { key: "analytics-processor", maxAgeMs: 8 * 60 * 60 * 1000 },
  { key: "production-watchdog", maxAgeMs: 15 * 60 * 1000 },
];

export function evaluateWorkerHeartbeats(
  rows: WorkerHeartbeatRow[],
  nowMs = Date.now(),
) {
  const byKey = new Map(rows.map((row) => [row.worker_key, row]));

  return WORKER_HEALTH_RULES.map((rule) => {
    const row = byKey.get(rule.key);
    if (!row) {
      return {
        key: rule.key,
        ok: false,
        status: "missing" as const,
        lastSucceededAt: null,
        ageMs: null,
        maxAgeMs: rule.maxAgeMs,
        lastDurationMs: null,
        lastError: null,
      };
    }

    const successMs = row.last_succeeded_at ? Date.parse(row.last_succeeded_at) : NaN;
    const ageMs = Number.isFinite(successMs) ? Math.max(0, nowMs - successMs) : null;
    const stale = ageMs == null || ageMs > rule.maxAgeMs;
    const failedSinceLastSuccess = Boolean(
      row.last_failed_at &&
      (!row.last_succeeded_at || Date.parse(row.last_failed_at) > Date.parse(row.last_succeeded_at)),
    );

    return {
      key: rule.key,
      ok: !stale && !failedSinceLastSuccess,
      status: failedSinceLastSuccess ? "error" as const : stale ? "stale" as const : "ok" as const,
      lastSucceededAt: row.last_succeeded_at,
      ageMs,
      maxAgeMs: rule.maxAgeMs,
      lastDurationMs: row.last_duration_ms,
      lastError: row.last_error,
    };
  });
}


export function incidentsAllowHealthyStatus(input: {
  critical: number;
  error: number;
  warning?: number;
}) {
  return input.critical === 0 && input.error === 0;
}
