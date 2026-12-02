import { describe, expect, it } from "vitest";
import { evaluatePublishingQueueHealth, type PublishingQueueRow } from "./publishing-queue-health";
const NOW = Date.parse("2026-11-03T12:00:00Z");
const row = (partial: Partial<PublishingQueueRow>): PublishingQueueRow => ({
  id: "target-1", content_id: "post-1", social_account_id: "account-1",
  status: "queued", scheduled_at: "2026-11-03T11:30:00Z",
  updated_at: "2026-11-03T11:30:00Z", ...partial,
});
describe("publishing queue health", () => {
  it("flags a queued post after fifteen minutes of grace", () => {
    expect(evaluatePublishingQueueHealth([row({})], NOW)).toMatchObject([
      { targetId: "target-1", kind: "overdue" },
    ]);
  });
  it("does not flag posts that are not due or within grace", () => {
    expect(evaluatePublishingQueueHealth([
      row({ scheduled_at: "2026-11-03T11:50:00Z" }),
      row({ scheduled_at: "2026-11-03T13:00:00Z" }),
      row({ scheduled_at: null }),
    ], NOW)).toEqual([]);
  });
  it("flags publishing attempts stuck over ten minutes", () => {
    expect(evaluatePublishingQueueHealth([row({
      status: "publishing", updated_at: "2026-11-03T11:45:00Z",
    })], NOW)).toMatchObject([{ kind: "stalled" }]);
  });
  it("flags needs_review targets immediately so monitoring alerts remain active until resolved", () => {
    expect(evaluatePublishingQueueHealth([row({
      status: "needs_review", updated_at: "2026-11-03T11:59:00Z",
    })], NOW)).toMatchObject([{ targetId: "target-1", kind: "needs_review", ageMs: 60_000 }]);
  });
  it("never flags finished posts for automatic retry", () => {
    expect(evaluatePublishingQueueHealth([
      row({ status: "published" }),row({ status: "failed" }),row({ status: "canceled" }),
    ], NOW)).toEqual([]);
  });
  it("does not flag invalid timestamps", () => {
    expect(evaluatePublishingQueueHealth([row({ scheduled_at: "invalid" })], NOW)).toEqual([]);
  });
});
