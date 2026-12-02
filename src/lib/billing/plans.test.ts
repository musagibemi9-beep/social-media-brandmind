import { describe, it, expect } from "vitest";
import { BRANDMIND_PLANS, connectionSlots, DEFAULT_FREE_ACCOUNT_LIMIT, normalizePlanKey, visiblePlan } from "./plans";

describe("SaaS brand-level account slots and reconciled 4-tier architecture", () => {
  it("defaults new workspaces to Free (4 social accounts per brand)", () => {
    expect(DEFAULT_FREE_ACCOUNT_LIMIT).toBe(4);
    expect(connectionSlots({ used: 1 })).toEqual({
      used: 1,
      limit: 4,
      remaining: 3,
      limitReached: false,
    });
  });

  it("rejects new per-brand connections after Free (4) or Pro (5) slots fill", () => {
    expect(connectionSlots({ planKey: "free", used: 4 }).limitReached).toBe(true);
    expect(connectionSlots({ planKey: "pro", used: 4 })).toEqual({
      used: 4,
      limit: 5,
      remaining: 1,
      limitReached: false,
    });
    expect(connectionSlots({ planKey: "pro", used: 5 }).limitReached).toBe(true);
  });

  it("supports unlimited subscription-level per-brand accounts on Plus and preserves legacy capacity", () => {
    expect(connectionSlots({ planKey: "plus", used: 18 })).toEqual({
      used: 18,
      limit: null,
      remaining: null,
      limitReached: false,
    });
    expect(connectionSlots({ planKey: "legacy", accountLimit: 8, used: 5 })).toEqual({
      used: 5,
      limit: 8,
      remaining: 3,
      limitReached: false,
    });
  });

  it("reconciles canonical 4 tiers and normalizes legacy creator/studio aliases safely", () => {
    expect(BRANDMIND_PLANS.map((p) => p.key)).toEqual(["free", "pro", "plus", "custom"]);
    expect(BRANDMIND_PLANS.map((p) => p.accountLimitPerBrand)).toEqual([4, 5, null, null]);
    expect(BRANDMIND_PLANS.map((p) => p.brandsLimit)).toEqual([1, 3, 15, null]);
    expect(BRANDMIND_PLANS.map((p) => p.storageMiB)).toEqual([100, 10240, 40960, null]);
    expect(normalizePlanKey("creator")).toBe("pro");
    expect(normalizePlanKey("studio")).toBe("plus");
    expect(visiblePlan("creator")?.key).toBe("pro");
    expect(visiblePlan("enterprise")).toBeNull();
  });
});
