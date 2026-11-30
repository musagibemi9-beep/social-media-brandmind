import { describe, expect, it } from "vitest";
import { runEntitlementEngine, runOutcomeEngine, runRelevanceEngine } from "./three-engines";

describe("Three strictly separated ARSTARCOM decision engines", () => {
  it("Relevance ranks tools strictly by role/goals/state without considering payments", () => {
    const ownerRanked = runRelevanceEngine({
      role: "owner",
      goals: ["sales"],
      challenges: ["lead_capture"],
      hasBrand: true,
      connectedAccounts: 1,
      draftCount: 2,
      leadsCount: 3,
    });
    expect(["crm", "brand_intelligence", "customer_inbox"]).toContain(ownerRanked[0].tool.id);

    const noBrandRanked = runRelevanceEngine({
      role: "creator",
      goals: [],
      hasBrand: false,
      connectedAccounts: 0,
      draftCount: 0,
      leadsCount: 0,
    });
    expect(noBrandRanked[0].tool.id).toBe("brands");
  });

  it("Entitlement checks free core immunity, plan flags, and quota ceilings strictly", () => {
    const freeSnapshot = {
      planKey: "free",
      featureFlags: { campaigns: false, manual_core: true },
      usage: { publications: 60 },
      limits: { publications: 60 },
    };
    expect(runEntitlementEngine({ snapshot: freeSnapshot, feature: "analytics" })).toMatchObject({
      allowed: true,
      reason: "free_core",
    });
    expect(runEntitlementEngine({ snapshot: freeSnapshot, feature: "campaigns" })).toMatchObject({
      allowed: false,
      reason: "upgrade_or_grant_required",
    });
    expect(
      runEntitlementEngine({ snapshot: freeSnapshot, feature: "manual_core", meterKey: "publications" }),
    ).toMatchObject({ allowed: false, reason: "quota_reached", remaining: 0 });
  });

  it("Outcome evaluates only real verified outcomes and excludes synthetic records", () => {
    const res = runOutcomeEngine([
      { id: "1", outcomeType: "sale_confirmed", stage: "won", isSynthetic: false },
      { id: "2", outcomeType: "quotation_requested", stage: "qualified", isSynthetic: false },
      { id: "3", outcomeType: "sale_confirmed", stage: "won", isSynthetic: true },
    ]);
    expect(res.realLeadsCount).toBe(2);
    expect(res.confirmedOutcomesCount).toBe(1);
    expect(res.conversionRatePct).toBe(50);
    expect(res.includesSyntheticData).toBe(false);
  });
});
