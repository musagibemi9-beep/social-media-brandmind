import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import {
  computeEffectiveFeatureFlags,
  computeEffectiveLimit,
  evaluateWorkspaceStorageAllowance,
  filterActiveExtensions,
  resolveEffectivePlanKey,
  resolveWorkspacePlanLabel,
  type ExtensionGrantRecord,
} from "./workspace-usage-math";
import { computeWorkspaceUsageSummary } from "./workspace-usage";

describe("workspace usage & sustainable entitlement resolution", () => {
  it("degrades unpaid paid plan keys safely to free while preserving legacy", () => {
    expect(resolveEffectivePlanKey({ planKey: "pro", paymentStatus: "not_configured" })).toEqual({
      key: "free",
      isPaidActive: false,
    });
    expect(resolveEffectivePlanKey({ planKey: "plus", paymentStatus: "cancelled" })).toEqual({
      key: "free",
      isPaidActive: false,
    });
    expect(resolveEffectivePlanKey({ planKey: "pro", paymentStatus: "active" })).toEqual({
      key: "pro",
      isPaidActive: true,
    });
    expect(resolveEffectivePlanKey({ planKey: "creator", paymentStatus: "active" })).toEqual({
      key: "pro",
      isPaidActive: true,
    });
    expect(resolveEffectivePlanKey({ planKey: "legacy", paymentStatus: "not_configured" })).toEqual({
      key: "legacy",
      isPaidActive: false,
    });
    expect(resolveWorkspacePlanLabel({ planKey: "free", paymentStatus: "free" })).toBe("Free / Manage");
    expect(resolveWorkspacePlanLabel({ planKey: "legacy", paymentStatus: "not_configured" })).toBe("Existing access (Legacy)");
  });

  it("applies only non-revoked, in-window additive and capability extension grants", () => {
    const now = Date.parse("2026-11-29T12:00:00Z");
    const grants: ExtensionGrantRecord[] = [
      {
        id: "1",
        extension_key: "socialAccounts",
        units: 2,
        starts_at: "2026-11-01T00:00:00Z",
        expires_at: "2026-12-30T00:00:00Z",
        revoked_at: null,
      },
      {
        id: "2",
        extension_key: "socialAccounts",
        units: 5,
        starts_at: "2026-10-01T00:00:00Z",
        expires_at: "2026-11-01T00:00:00Z",
        revoked_at: null,
      },
      {
        id: "3",
        extension_key: "aiActions",
        units: 200,
        starts_at: "2026-11-01T00:00:00Z",
        expires_at: "2026-12-30T00:00:00Z",
        revoked_at: "2026-11-15T00:00:00Z",
      },
      {
        id: "4",
        extension_key: "crm",
        units: 1,
        starts_at: "2026-11-01T00:00:00Z",
        expires_at: "2026-12-30T00:00:00Z",
        revoked_at: null,
      },
    ];
    const active = filterActiveExtensions(grants, now);
    expect(active.map((g) => g.id)).toEqual(["1", "4"]);
    expect(computeEffectiveLimit(4, "accounts", active)).toBe(6);
    expect(computeEffectiveLimit(50, "ai_actions", active)).toBe(50);
    expect(computeEffectiveLimit(null, "publications", active)).toBeNull();
    const flags = computeEffectiveFeatureFlags({ manual_core: true, crm: false }, active);
    expect(flags.crm).toBe(true);
    expect(flags.manual_core).toBe(true);
  });

  it("fails storage allowance safely (503) rather than defaulting unavailable accounting to zero", () => {
    expect(
      evaluateWorkspaceStorageAllowance({
        limitMb: 100,
        limitAvailable: true,
        usedBytes: null,
        usedAvailable: false,
        incomingBytes: 1024,
      }),
    ).toMatchObject({ ok: false, status: 503, reason: "accounting_unavailable" });

    expect(
      evaluateWorkspaceStorageAllowance({
        limitMb: null,
        limitAvailable: false,
        usedBytes: 0,
        usedAvailable: true,
        incomingBytes: 1024,
      }),
    ).toMatchObject({ ok: false, status: 503, reason: "accounting_unavailable" });

    expect(
      evaluateWorkspaceStorageAllowance({
        limitMb: 1,
        limitAvailable: true,
        usedBytes: 900_000,
        usedAvailable: true,
        incomingBytes: 200_000,
      }),
    ).toMatchObject({ ok: false, status: 413, reason: "limit_reached" });

    expect(
      evaluateWorkspaceStorageAllowance({
        limitMb: null,
        limitAvailable: true,
        usedBytes: null,
        usedAvailable: false,
        incomingBytes: 5_000_000,
      }),
    ).toEqual({ ok: true });

    // Staged upload finalisation: exclude staged bytes already counted in storage.objects
    expect(
      evaluateWorkspaceStorageAllowance({
        limitMb: 1,
        limitAvailable: true,
        usedBytes: 1_000_000,
        usedAvailable: true,
        incomingBytes: 400_000,
        excludeBytes: 400_000,
      }),
    ).toEqual({ ok: true });

    expect(
      evaluateWorkspaceStorageAllowance({
        limitMb: 1,
        limitAvailable: true,
        usedBytes: 900_000,
        usedAvailable: true,
        incomingBytes: 400_000,
        excludeBytes: 200_000,
      }),
    ).toMatchObject({ ok: false, status: 413, reason: "limit_reached" });
  });

  it.each([false, true])("isolates metric failures and fails closed on entitlement lookup failure=%s", async (extensionFailure) => {
    const fakeSupabase = {
      from: (table: string) => {
        if (table === "brandmind_workspace_subscriptions") {
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: vi.fn().mockResolvedValue({
                  data: {
                    plan_key: "free",
                    account_limit: 4,
                    payment_status: "free",
                    access_grant_source: null,
                    provider_subscription_id: null,
                    payment_verified_at: null,
                    trial_ends_at: null,
                    grace_ends_at: null,
                  },
                  error: null,
                }),
              }),
            }),
          };
        }
        if (table === "arstar_plans") {
          return {
            select: vi.fn().mockResolvedValue({
              data: [
                {
                  key: "free",
                  name: "Free",
                  tagline: "Manage",
                  monthly_usd_cents: 0,
                  yearly_usd_cents: 0,
                  brand_limit: 1,
                  account_limit: 4,
                  seat_limit: 1,
                  publication_limit: 60,
                  ai_action_limit: 50,
                  storage_mb: 100,
                  report_run_limit: 5,
                  campaign_limit: 0,
                  workflow_capacity: 0,
                  feature_flags: { manual_core: true },
                },
              ],
              error: null,
            }),
          };
        }
        if (table === "arstar_extension_grants") {
            return {
              select: () => ({
                eq: () => ({
                  order: vi.fn().mockResolvedValue(extensionFailure ? { data: null, error: { message: "extension lookup unavailable" } } : { data: [], error: null }),
                }),
              }),
            };
        }
        if (table === "arstar_workspace_custom_policies") {
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
              }),
            }),
          };
        }
        if (table === "brands") {
          return {
            select: () => ({
              eq: vi.fn().mockResolvedValue({ data: [{ id: "brand-1", status: "active" }], error: null }),
            }),
          };
        }
        if (table === "social_accounts") {
          return {
            select: () => ({
              in: vi.fn().mockResolvedValue({ data: [{ id: "acc-1", metadata: {} }, { id: "acc-2", metadata: {} }], error: null }),
            }),
          };
        }
        if (table === "workspace_members") {
          return {
            select: () => ({
              eq: vi.fn().mockResolvedValue({ count: null, error: { message: "seat count timeout" } }),
            }),
          };
        }
        if (table === "arstar_publication_usage") {
          return {
            select: () => ({
              eq: () => ({
                gte: () => ({
                  lt: vi.fn().mockResolvedValue({ count: 3, error: null }),
                }),
              }),
            }),
          };
        }
        if (table === "arstar_usage_counters") {
          return {
            select: () => ({
              eq: () => ({
                eq: vi.fn().mockResolvedValue({ data: [{ metric: "ai_actions", used: 4 }], error: null }),
              }),
            }),
          };
        }
        return {
          select: () => ({
            eq: () => ({ maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }) }),
          }),
        };
      },
      rpc: vi.fn().mockResolvedValue({ data: 5_242_880, error: null }),
    };

    const summary = await computeWorkspaceUsageSummary(
      fakeSupabase as unknown as Parameters<typeof computeWorkspaceUsageSummary>[0],
      "ws-1",
    );

    expect(summary).not.toBeNull();
    expect(summary?.degraded).toBe(true);
    expect(summary?.usage.brands).toBe(1);
    expect(summary?.usage.accounts).toBe(2);
    expect(summary?.usage.publications).toBe(3);
    expect(summary?.usage.ai_actions).toBe(4);
    expect(summary?.usage.storage_mb).toBe(5);
    expect(summary?.usage.seats).toBeNull();
    if (extensionFailure) {
      expect(summary?.limits.storage_mb).toBeNull();
      expect(summary?.storageThreshold.limitBytes).toBeNull();
      expect(summary?.unavailableMetrics).toContain("storage_mb");
      expect(summary?.planLabel).not.toBe("Unavailable");
    } else {
      expect(summary?.unavailableMetrics).toEqual(["seats"]);
    }
  });
});
