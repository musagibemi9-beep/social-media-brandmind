export const DEFAULT_PUBLISH_BUDGET_MS = 48_000;
export const MIN_PROVIDER_HEADROOM_MS = 12_000;

export function getRemainingPublishBudgetMs(
  startedAtMs: number,
  totalBudgetMs = DEFAULT_PUBLISH_BUDGET_MS,
  nowMs = Date.now(),
): number {
  return Math.max(0, startedAtMs + totalBudgetMs - nowMs);
}

export function hasPublishHeadroom(
  startedAtMs: number,
  minHeadroomMs = MIN_PROVIDER_HEADROOM_MS,
  totalBudgetMs = DEFAULT_PUBLISH_BUDGET_MS,
  nowMs = Date.now(),
): boolean {
  return getRemainingPublishBudgetMs(startedAtMs, totalBudgetMs, nowMs) >= minHeadroomMs;
}

export function clampStepTimeoutMs(
  desiredMs: number,
  deadlineMs: number | undefined,
  minMs = 2_000,
  nowMs = Date.now(),
): number {
  if (!deadlineMs || !Number.isFinite(deadlineMs)) return desiredMs;
  const remaining = deadlineMs - nowMs;
  if (remaining < minMs) return 0;
  return Math.min(desiredMs, Math.floor(remaining));
}
