import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: vi.fn(),
}));

import {
  estimateStorageMonthlyComparison,
  INFRA_COST_ASSUMPTIONS,
  isInternalOrSyntheticAccount,
} from "./commercial-research";

describe("Team B commercial research economics & validation separation", () => {
  it("explicitly marks provider invoices unavailable and calculates hybrid R2 vs Supabase storage estimates", () => {
    expect(INFRA_COST_ASSUMPTIONS.costSource).toBe("estimated_model");
    expect(INFRA_COST_ASSUMPTIONS.providerInvoiceAvailable).toBe(false);

    const cmp = estimateStorageMonthlyComparison({
      storedBytes: 50 * 1024 * 1024 * 1024, // 50 GiB
      monthlyEgressBytes: 200 * 1024 * 1024 * 1024, // 200 GiB egress
      monthlyUploadOps: 100_000,
      monthlyReadOps: 1_000_000,
    });

    expect(cmp.storedGiB).toBe(50);
    expect(cmp.egressGiB).toBe(200);
    expect(cmp.supabaseEstimatedUsd).toBeGreaterThan(cmp.r2EstimatedUsd);
    expect(cmp.monthlySavingsWithR2Usd).toBeGreaterThan(10);
    expect(cmp.costSource).toBe("estimated_model");
  });

  it("distinguishes real customer accounts from internal test & synthetic demo workspaces", () => {
    expect(isInternalOrSyntheticAccount({ ownerEmail: "founder@kampalacraft.co.ug" })).toBe(false);
    expect(isInternalOrSyntheticAccount({ isInternalTestFlag: true, ownerEmail: "real@company.com" })).toBe(true);
    expect(isInternalOrSyntheticAccount({ ownerEmail: "audit@synthetic.invalid" })).toBe(true);
    expect(isInternalOrSyntheticAccount({ ownerEmail: "synthetic@brandmind.test" })).toBe(true);
    expect(isInternalOrSyntheticAccount({ workspaceName: "Arstar Synthetic Studio" })).toBe(true);
  });
});
