import { describe, expect, it } from "vitest";
import {
  computeEffectiveFeatureFlags,
  computeEffectiveLimit,
  evaluateWorkspaceStorageAllowance,
  filterActiveExtensions,
  resolveEffectivePlanKey,
  resolveWorkspacePlanLabel,
  type ExtensionGrantRecord,
} from "./workspace-usage-math";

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
});
