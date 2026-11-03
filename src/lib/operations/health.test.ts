import { describe, expect, it } from "vitest";
import { evaluateWorkerHeartbeats, incidentsAllowHealthyStatus, type WorkerHeartbeatRow } from "./health";

const NOW = Date.parse("2026-11-02T20:00:00Z");

function row(input: Partial<WorkerHeartbeatRow> & Pick<WorkerHeartbeatRow, "worker_key">): WorkerHeartbeatRow {
  return {
    worker_key: input.worker_key,
    status: input.status ?? "ok",
    last_started_at: input.last_started_at ?? "2026-11-02T19:59:00Z",
    last_succeeded_at: input.last_succeeded_at ?? "2026-11-02T19:59:30Z",
    last_failed_at: input.last_failed_at ?? null,
    last_error: input.last_error ?? null,
    last_duration_ms: input.last_duration_ms ?? 500,
    metadata: input.metadata ?? {},
    updated_at: input.updated_at ?? "2026-11-02T19:59:30Z",
  };
}

describe("evaluateWorkerHeartbeats", () => {
  it("marks all workers healthy when successes are inside their freshness windows", () => {
    const result = evaluateWorkerHeartbeats([
      row({ worker_key: "publishing-processor", last_succeeded_at: "2026-11-02T19:58:30Z" }),
      row({ worker_key: "learning-processor", last_succeeded_at: "2026-11-02T19:15:00Z" }),
      row({ worker_key: "analytics-processor", last_succeeded_at: "2026-11-02T15:00:00Z" }),
      row({ worker_key: "production-watchdog", last_succeeded_at: "2026-11-02T19:50:00Z" }),
    ], NOW);

    expect(result.every((item) => item.ok)).toBe(true);
  });

  it("marks a missing worker unhealthy", () => {
    const result = evaluateWorkerHeartbeats([], NOW);
    expect(result.every((item) => item.status === "missing" && !item.ok)).toBe(true);
  });

  it("marks publishing stale after five minutes", () => {
    const result = evaluateWorkerHeartbeats([
      row({ worker_key: "publishing-processor", last_succeeded_at: "2026-11-02T19:54:00Z" }),
    ], NOW);

    const publishing = result.find((item) => item.key === "publishing-processor");
    expect(publishing?.status).toBe("stale");
    expect(publishing?.ok).toBe(false);
  });

  it("marks the production watchdog stale after fifteen minutes", () => {
    const result = evaluateWorkerHeartbeats([
      row({ worker_key: "production-watchdog", last_succeeded_at: "2026-11-02T19:44:00Z" }),
    ], NOW);

    const watchdog = result.find((item) => item.key === "production-watchdog");
    expect(watchdog?.status).toBe("stale");
    expect(watchdog?.ok).toBe(false);
  });

  it("marks a recent failure unhealthy even when the last success is fresh", () => {
    const result = evaluateWorkerHeartbeats([
      row({
        worker_key: "publishing-processor",
        last_succeeded_at: "2026-11-02T19:59:00Z",
        last_failed_at: "2026-11-02T19:59:30Z",
        last_error: "database timeout",
      }),
    ], NOW);

    const publishing = result.find((item) => item.key === "publishing-processor");
    expect(publishing?.status).toBe("error");
    expect(publishing?.lastError).toBe("database timeout");
  });

  it("does not fail health when an older failure was followed by a success", () => {
    const result = evaluateWorkerHeartbeats([
      row({
        worker_key: "analytics-processor",
        last_failed_at: "2026-11-02T13:00:00Z",
        last_succeeded_at: "2026-11-02T14:00:00Z",
      }),
    ], NOW);

    const analytics = result.find((item) => item.key === "analytics-processor");
    expect(analytics?.status).toBe("ok");
    expect(analytics?.ok).toBe(true);
  });
});


describe("incidentsAllowHealthyStatus", () => {
  it("allows warnings without degrading production health", () => {
    expect(incidentsAllowHealthyStatus({ critical: 0, error: 0, warning: 3 })).toBe(true);
  });

  it("degrades health for open error incidents", () => {
    expect(incidentsAllowHealthyStatus({ critical: 0, error: 1, warning: 0 })).toBe(false);
  });

  it("degrades health for open critical incidents", () => {
    expect(incidentsAllowHealthyStatus({ critical: 1, error: 0, warning: 0 })).toBe(false);
  });
});
