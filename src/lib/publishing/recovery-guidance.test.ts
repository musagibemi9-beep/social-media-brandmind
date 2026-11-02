import { describe, expect, it } from "vitest";
import { getPublishingRecoveryGuidance } from "./recovery-guidance";

describe("getPublishingRecoveryGuidance", () => {
  it("allows a failed target to be retried only when the account is connected", () => {
    expect(getPublishingRecoveryGuidance({
      targetStatus: "failed",
      accountStatus: "connected",
    })).toEqual({
      action: "retry_publish",
      reason: "The destination is connected now. Review the previous provider error, then retry only with user approval.",
      requiresUserApproval: true,
    });
  });

  it.each(["expired", "revoked", "error", "disconnected"])(
    "requires reconnect for account status %s",
    (accountStatus) => {
      const guidance = getPublishingRecoveryGuidance({
        targetStatus: "failed",
        accountStatus,
      });
      expect(guidance.action).toBe("reconnect_account");
      expect(guidance.requiresUserApproval).toBe(false);
    },
  );

  it("requires reconnect when the destination account is missing", () => {
    expect(getPublishingRecoveryGuidance({
      targetStatus: "failed",
      accountStatus: null,
    }).action).toBe("reconnect_account");
  });

  it("flags a publishing target stuck for more than ten minutes", () => {
    const now = Date.parse("2026-11-02T20:00:00Z");
    const guidance = getPublishingRecoveryGuidance({
      targetStatus: "publishing",
      accountStatus: "connected",
      targetUpdatedAt: "2026-11-02T19:45:00Z",
    }, now);
    expect(guidance.action).toBe("inspect_stuck_publish");
  });

  it("waits for a recently updated publishing target", () => {
    const now = Date.parse("2026-11-02T20:00:00Z");
    const guidance = getPublishingRecoveryGuidance({
      targetStatus: "publishing",
      accountStatus: "connected",
      targetUpdatedAt: "2026-11-02T19:55:00Z",
    }, now);
    expect(guidance.action).toBe("wait");
  });
});
