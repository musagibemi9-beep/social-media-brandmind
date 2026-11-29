export type PublishingQueueRow = {
  id: string;
  status: string;
  scheduled_at: string | null;
  updated_at: string | null;
  content_id: string;
  social_account_id: string;
};

export type PublishingQueueIssue = {
  targetId: string;
  contentId: string;
  socialAccountId: string;
  kind: "overdue" | "stalled" | "needs_review";
  ageMs: number;
};

export const PUBLISHING_OVERDUE_GRACE_MS = 15 * 60 * 1000;
export const PUBLISHING_STALLED_GRACE_MS = 10 * 60 * 1000;

// Report only. Never automatically retry uncertain publishing attempts:
// the provider may have accepted a post before the worker timed out.
export function evaluatePublishingQueueHealth(
  targets: readonly PublishingQueueRow[],
  nowMs = Date.now(),
): PublishingQueueIssue[] {
  const issues: PublishingQueueIssue[] = [];
  for (const target of targets) {
    if (target.status === "queued" && target.scheduled_at) {
      const due = Date.parse(target.scheduled_at);
      if (!Number.isFinite(due)) continue;
      const ageMs = nowMs - due;
      if (ageMs > PUBLISHING_OVERDUE_GRACE_MS) {
        issues.push({ targetId: target.id, contentId: target.content_id,
          socialAccountId: target.social_account_id, kind: "overdue", ageMs });
      }
    } else if (target.status === "publishing" && target.updated_at) {
      const started = Date.parse(target.updated_at);
      if (!Number.isFinite(started)) continue;
      const ageMs = nowMs - started;
      if (ageMs > PUBLISHING_STALLED_GRACE_MS) {
        issues.push({ targetId: target.id, contentId: target.content_id,
          socialAccountId: target.social_account_id, kind: "stalled", ageMs });
      }
    } else if (target.status === "needs_review") {
      const parsed = target.updated_at ? Date.parse(target.updated_at) : NaN;
      const ageMs = Number.isFinite(parsed) ? Math.max(0, nowMs - parsed) : 0;
      issues.push({ targetId: target.id, contentId: target.content_id,
        socialAccountId: target.social_account_id, kind: "needs_review", ageMs });
    }
  }
  return issues;
}
