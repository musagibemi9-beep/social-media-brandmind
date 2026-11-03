import { describe, expect, it } from "vitest";
import { findCrossBrandReuseConflicts } from "./cross-brand-account-reuse";

const candidate = {
  id: "candidate-1",
  platform: "facebook",
  provider_account_id: "page-123",
};

describe("findCrossBrandReuseConflicts", () => {
  it("flags the same provider account when actively linked to another brand", () => {
    expect(findCrossBrandReuseConflicts([candidate], [{
      brand_id: "brand-b",
      brand_name: "Brand B",
      platform: "facebook",
      provider_account_id: "page-123",
      status: "connected",
      metadata: {},
    }], "brand-a")).toEqual([{
      candidateId: "candidate-1",
      brandId: "brand-b",
      brandName: "Brand B",
    }]);
  });

  it("ignores the current brand", () => {
    expect(findCrossBrandReuseConflicts([candidate], [{
      brand_id: "brand-a",
      platform: "facebook",
      provider_account_id: "page-123",
      status: "connected",
    }], "brand-a")).toEqual([]);
  });

  it("ignores disconnected and archived historical assignments", () => {
    expect(findCrossBrandReuseConflicts([candidate], [
      {
        brand_id: "brand-b",
        platform: "facebook",
        provider_account_id: "page-123",
        status: "disconnected",
      },
      {
        brand_id: "brand-c",
        platform: "facebook",
        provider_account_id: "page-123",
        status: "connected",
        metadata: { brandmindArchived: true },
      },
    ], "brand-a")).toEqual([]);
  });

  it("does not confuse identical provider IDs across different platforms", () => {
    expect(findCrossBrandReuseConflicts([candidate], [{
      brand_id: "brand-b",
      platform: "instagram",
      provider_account_id: "page-123",
      status: "connected",
    }], "brand-a")).toEqual([]);
  });
});
