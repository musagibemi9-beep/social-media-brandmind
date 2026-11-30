import { describe, expect, it } from "vitest";
import {
  clampStepTimeoutMs,
  DEFAULT_PUBLISH_BUDGET_MS,
  getRemainingPublishBudgetMs,
  hasPublishHeadroom,
  MIN_PROVIDER_HEADROOM_MS,
} from "./execution-budget";
import { getRecordedRetryBlock, isUncertainPublishFailure } from "./uncertain-publish";

describe("publishing execution budget & uncertain-outcome guards", () => {
  it("computes remaining budget and stops claiming new destinations below headroom", () => {
    const start = 1_000_000;
    expect(getRemainingPublishBudgetMs(start, DEFAULT_PUBLISH_BUDGET_MS, start + 10_000)).toBe(38_000);
    expect(hasPublishHeadroom(start, MIN_PROVIDER_HEADROOM_MS, DEFAULT_PUBLISH_BUDGET_MS, start + 35_000)).toBe(true);
    expect(hasPublishHeadroom(start, MIN_PROVIDER_HEADROOM_MS, DEFAULT_PUBLISH_BUDGET_MS, start + 36_001)).toBe(false);
    expect(getRemainingPublishBudgetMs(start, DEFAULT_PUBLISH_BUDGET_MS, start + 60_000)).toBe(0);
  });

  it("clamps per-request timeouts to remaining deadline and signals 0 when exhausted", () => {
    const deadline = 50_000;
    expect(clampStepTimeoutMs(15_000, undefined, 2_000, 40_000)).toBe(15_000);
    expect(clampStepTimeoutMs(15_000, deadline, 2_000, 42_500)).toBe(7_500);
    expect(clampStepTimeoutMs(15_000, deadline, 2_000, 48_500)).toBe(0);
  });

  it("distinguishes provable pre-submit aborts from uncertain in-flight timeouts", () => {
    expect(
      isUncertainPublishFailure({
        status: 504,
        providerResponse: { code: "EXECUTION_DEADLINE_EXCEEDED", preSubmit: true },
      }),
    ).toBe(false);

    expect(
      isUncertainPublishFailure({
        status: 504,
        providerResponse: { code: "PROVIDER_TIMEOUT" },
      }),
    ).toBe(true);

    expect(
      isUncertainPublishFailure({
        status: 503,
        providerResponse: { code: "PUBLISH_RESULT_NOT_SAVED", providerPostId: "post-123" },
      }),
    ).toBe(true);

    expect(
      getRecordedRetryBlock({ providerPostId: "post-123", publishedAt: null, lastError: null }),
    ).toContain("publication evidence");
    expect(
      getRecordedRetryBlock({
        providerPostId: null,
        publishedAt: null,
        lastError: "Execution deadline reached before contacting this destination; no post was sent.",
      }),
    ).toBeNull();
  });
});
