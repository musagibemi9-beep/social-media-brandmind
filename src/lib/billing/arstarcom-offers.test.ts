import { describe, it, expect } from "vitest";
import { OFFERS, AI_PASS, STORAGE_PACKAGES, proposedFeatureAllowed } from "./arstarcom-offers";

describe("approved ARSTARCOM offer design", () => {
  it("preserves reconciled brand capacities, per-brand accounts, MiB storage, and USD pricing", () => {
    expect(OFFERS.map((p) => p.brands)).toEqual([1, 3, 15, null]);
    expect(OFFERS.map((p) => p.accountsPerBrand)).toEqual([4, 5, null, null]);
    expect(OFFERS.map((p) => p.monthlyCents)).toEqual([0, 999, 4999, null]);
    expect(OFFERS.map((p) => p.storageMB)).toEqual([100, 10240, 40960, null]);
    expect(STORAGE_PACKAGES.map((s) => s.storageGiB)).toEqual([1, 5, 10, 25, 50, 100]);
  });

  it("keeps core access and basic CRM free while separating advanced permissions", () => {
    expect(proposedFeatureAllowed("free", "connectExternal")).toBe(true);
    expect(proposedFeatureAllowed("free", "crmBasic")).toBe(true);
    expect(proposedFeatureAllowed("free", "crmAutomation")).toBe(false);
    expect(proposedFeatureAllowed("free", "advancedPlanning")).toBe(false);
    expect(proposedFeatureAllowed("pro", "advancedPlanning")).toBe(true);
    expect(proposedFeatureAllowed("pro", "crmAutomation")).toBe(true);
    expect(proposedFeatureAllowed("pro", "websiteAnalytics")).toBe(false);
    expect(proposedFeatureAllowed("plus", "customerEmailDraft")).toBe(false);
  });

  it("makes performance reporting free at every proposed tier", () => {
    for (const tier of ["free", "pro", "plus", "custom"] as const) {
      expect(proposedFeatureAllowed(tier, "basicAnalytics")).toBe(true);
      expect(proposedFeatureAllowed(tier, "detailedSocialAnalytics")).toBe(true);
    }
  });

  it("reserves campaigns for paid offers while keeping basic planning free", () => {
    expect(OFFERS.map((p) => p.allowances?.campaigns ?? null)).toEqual([0, 15, 75, null]);
    expect(proposedFeatureAllowed("free", "planBasic")).toBe(true);
    expect(proposedFeatureAllowed("free", "campaignCreate")).toBe(false);
    expect(proposedFeatureAllowed("free", "campaignManage")).toBe(false);
    expect(proposedFeatureAllowed("pro", "campaignCreate")).toBe(true);
  });

  it("requires explicit Custom grants and denies unknown tools", () => {
    expect(proposedFeatureAllowed("custom", "customerEmailDraft")).toBe(false);
    expect(proposedFeatureAllowed("custom", "customerEmailDraft", ["customerEmailDraft"])).toBe(true);
    expect(proposedFeatureAllowed("plus", "unknown")).toBe(false);
  });

  it("keeps the access pass independent from permissions", () => {
    expect(AI_PASS).toMatchObject({ priceCents: 99, days: 30, additionalActions: 200 });
  });
});
