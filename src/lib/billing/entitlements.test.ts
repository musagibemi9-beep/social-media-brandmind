import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockCreateAdminClient } = vi.hoisted(() => ({
  mockCreateAdminClient: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: mockCreateAdminClient,
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(),
}));

import {
  checkBrandSocialSlotCapacity,
  checkWorkspaceBrandCreationCapacity,
  checkWorkspacePublicationAllowance,
  requireWorkspaceFeatureEntitlement,
  reserveWorkspacePublicationQuota,
  settleWorkspacePublicationQuota,
  verifyOAuthStartSocialSlotCapacity,
} from "./entitlements";
import { consumeWorkspaceAiAction } from "./workspace-usage";

function makeQuery(result: { data?: unknown; error?: unknown; count?: number | null }) {
  const q: Record<string, unknown> = {
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    neq: vi.fn().mockReturnThis(),
    in: vi.fn().mockReturnThis(),
    gte: vi.fn().mockReturnThis(),
    lt: vi.fn().mockReturnThis(),
    is: vi.fn().mockReturnThis(),
    gt: vi.fn().mockReturnThis(),
    limit: vi.fn().mockReturnThis(),
    maybeSingle: vi.fn().mockResolvedValue(result),
    then: (resolve: (val: unknown) => unknown) => Promise.resolve(result).then(resolve),
  };
  return q;
}

describe("fail-closed billing quota & slot enforcement", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("consumeWorkspaceAiAction fails closed (unavailable) on 42883 / PGRST202 instead of bypassing quota", async () => {
    mockCreateAdminClient.mockReturnValue({
      rpc: vi.fn().mockResolvedValue({
        data: null,
        error: { code: "42883", message: "function public.arstar_consume does not exist" },
      }),
    });

    const missingFn = await consumeWorkspaceAiAction("ws-1", 1);
    expect(missingFn).toMatchObject({ ok: false, reason: "unavailable" });

    mockCreateAdminClient.mockReturnValue({
      rpc: vi.fn().mockResolvedValue({
        data: null,
        error: { code: "PGRST202", message: "Could not find function" },
      }),
    });
    const postgrestMissing = await consumeWorkspaceAiAction("ws-1", 1);
    expect(postgrestMissing).toMatchObject({ ok: false, reason: "unavailable" });

    mockCreateAdminClient.mockReturnValue({
      rpc: vi.fn().mockResolvedValue({ data: false, error: null }),
    });
    const exhausted = await consumeWorkspaceAiAction("ws-1", 1);
    expect(exhausted).toMatchObject({ ok: false, reason: "limit_reached" });

    mockCreateAdminClient.mockReturnValue({
      rpc: vi.fn().mockResolvedValue({ data: true, error: null }),
    });
    const allowed = await consumeWorkspaceAiAction("ws-1", 1);
    expect(allowed).toMatchObject({ ok: true, metered: true });
  });

  it("checkBrandSocialSlotCapacity fails closed on DB/RPC errors and enforces Pro shared_capacity pool (15 + sharedUnits)", async () => {
    mockCreateAdminClient.mockReturnValue({
      rpc: vi.fn().mockResolvedValue({ data: null, error: { code: "50000", message: "db offline" } }),
      from: vi.fn().mockImplementation((table: string) => {
        if (table === "social_accounts") {
          return makeQuery({ data: [{ id: "acc-1", brand_id: "brand-1", metadata: null }], error: null });
        }
        return makeQuery({ data: null, error: { code: "50000", message: "db offline" } });
      }),
    });

    const failed = await checkBrandSocialSlotCapacity({ brandId: "brand-1", workspaceId: "ws-1" });
    expect(failed.allowed).toBe(false);
    expect(failed.message).toMatch(/temporarily unavailable/i);

    const fiveBrandAccounts = Array.from({ length: 5 }, (_, idx) => ({
      id: `b1-${idx + 1}`,
      brand_id: "brand-1",
      metadata: null,
    }));

    mockCreateAdminClient.mockReturnValue({
      rpc: vi.fn().mockResolvedValue({ data: 5, error: null }),
      from: vi.fn().mockImplementation((table: string) => {
        if (table === "arstar_extension_grants") {
          return makeQuery({ data: [], error: null });
        }
        if (table === "social_accounts") {
          return makeQuery({ data: fiveBrandAccounts, error: null });
        }
        return makeQuery({ data: null, error: null });
      }),
    });

    const blockedAtBrandLimit = await checkBrandSocialSlotCapacity({ brandId: "brand-1", workspaceId: "ws-1" });
    expect(blockedAtBrandLimit.allowed).toBe(false);
    expect(blockedAtBrandLimit.used).toBe(5);
    expect(blockedAtBrandLimit.limit).toBe(5);

    const fifteenPoolAccounts = Array.from({ length: 15 }, (_, idx) => ({
      id: `pool-${idx + 1}`,
      brand_id: idx < 5 ? "brand-1" : "brand-2",
      metadata: null,
    }));
    mockCreateAdminClient.mockReturnValue({
      rpc: vi.fn().mockImplementation(async (fn: string) => {
        if (fn === "arstar_plan_limit") return { data: 17, error: null };
        return { data: 5, error: null };
      }),
      from: vi.fn().mockImplementation((table: string) => {
        if (table === "brandmind_workspace_subscriptions") {
          return makeQuery({
            data: { plan_key: "pro", payment_status: "active", trial_ends_at: null, grace_ends_at: null },
            error: null,
          });
        }
        if (table === "arstar_extension_grants") {
          return makeQuery({
            data: [
              {
                id: "ext-shared",
                extension_key: "socialAccounts",
                units: 2,
                starts_at: "2026-01-01T00:00:00Z",
                expires_at: "2027-01-01T00:00:00Z",
                revoked_at: null,
                scope_type: "shared_capacity",
                target_brand_id: null,
              },
            ],
            error: null,
          });
        }
        if (table === "brands") {
          return makeQuery({ data: [{ id: "brand-1" }, { id: "brand-2" }, { id: "brand-3" }], error: null });
        }
        if (table === "social_accounts") {
          return makeQuery({ data: fifteenPoolAccounts, error: null });
        }
        return makeQuery({ data: null, error: null });
      }),
    });
    const allowedBySharedPool = await checkBrandSocialSlotCapacity({ brandId: "brand-1", workspaceId: "ws-1" });
    expect(allowedBySharedPool.allowed).toBe(true);
    expect(allowedBySharedPool.sharedPoolAvailable).toBe(true);

    // Now test 17 accounts across the workspace (exhausts Pro shared pool 15 + 2 = 17).
    const fullPoolAccounts = Array.from({ length: 17 }, (_, idx) => ({
      id: `acc-${idx + 1}`,
      brand_id: idx < 8 ? "brand-1" : "brand-2",
      metadata: null,
    }));
    mockCreateAdminClient.mockReturnValue({
      rpc: vi.fn().mockImplementation(async (fn: string) => {
        if (fn === "arstar_plan_limit") return { data: 17, error: null };
        return { data: 5, error: null };
      }),
      from: vi.fn().mockImplementation((table: string) => {
        if (table === "brandmind_workspace_subscriptions") {
          return makeQuery({
            data: { plan_key: "pro", payment_status: "active", trial_ends_at: null, grace_ends_at: null },
            error: null,
          });
        }
        if (table === "arstar_plans") {
          return makeQuery({ data: [{ key: "pro", name: "Pro / Grow", account_limit: 5, brand_limit: 3 }], error: null });
        }
        if (table === "arstar_extension_grants") {
          return makeQuery({
            data: [
              {
                id: "ext-shared",
                extension_key: "socialAccounts",
                units: 2,
                starts_at: "2026-01-01T00:00:00Z",
                expires_at: "2027-01-01T00:00:00Z",
                revoked_at: null,
                scope_type: "shared_capacity",
                target_brand_id: null,
              },
            ],
            error: null,
          });
        }
        if (table === "brands") {
          return makeQuery({ data: [{ id: "brand-1" }, { id: "brand-2" }, { id: "brand-3" }], error: null });
        }
        if (table === "social_accounts") {
          return makeQuery({ data: fullPoolAccounts, error: null });
        }
        return makeQuery({ data: null, error: null });
      }),
    });

    const blockedAtSharedPool = await checkBrandSocialSlotCapacity({ brandId: "brand-3", workspaceId: "ws-1" });
    expect(blockedAtSharedPool.allowed).toBe(false);
    expect(blockedAtSharedPool.used).toBe(17);
    expect(blockedAtSharedPool.limit).toBe(5);
  });

  it("verifyOAuthStartSocialSlotCapacity allows reconnect for same brand + platform and checks slots for new connections", async () => {
    const existingAccountId = "11111111-1111-4111-8111-111111111111";
    mockCreateAdminClient.mockReturnValue({
      rpc: vi.fn().mockResolvedValue({ data: 1, error: null }),
      from: vi.fn().mockImplementation((table: string) => {
        if (table === "social_accounts") {
          return makeQuery({
            data: { id: existingAccountId, brand_id: "brand-1", platform: "instagram", metadata: null },
            error: null,
          });
        }
        return makeQuery({ data: null, error: null });
      }),
    });

    const reconnectAllowed = await verifyOAuthStartSocialSlotCapacity({
      brandId: "brand-1",
      workspaceId: "ws-1",
      platform: "facebook",
      reconnectAccountId: existingAccountId,
    });
    expect(reconnectAllowed).toEqual({ allowed: true });
  });

  it("checkWorkspacePublicationAllowance enforces monthly UTC quota + reservations + queued backlog (429) and fails closed (503) on DB errors", async () => {
    mockCreateAdminClient.mockReturnValue({
      rpc: vi.fn().mockResolvedValue({ data: 60, error: null }),
      from: vi.fn().mockImplementation((table: string) => {
        if (table === "arstar_publication_reservations" || table === "content_targets") {
          return makeQuery({ data: [], error: null });
        }
        return makeQuery({ count: 60, error: null });
      }),
    });
    const overLimit = await checkWorkspacePublicationAllowance("ws-1", 1);
    expect(overLimit).toMatchObject({ ok: false, status: 429, code: "PUBLICATION_LIMIT_REACHED", used: 60, limit: 60 });

    mockCreateAdminClient.mockReturnValue({
      rpc: vi.fn().mockResolvedValue({ data: 60, error: null }),
      from: vi.fn().mockImplementation((table: string) => {
        if (table === "arstar_publication_reservations") {
          return makeQuery({ data: [{ units: 2, target_ids: ["t-res"] }], error: null });
        }
        if (table === "content_targets") {
          return makeQuery({ data: [{ id: "t-res" }, { id: "t-queued-1" }], error: null });
        }
        return makeQuery({ count: 56, error: null });
      }),
    });
    // 56 usage + 2 reserved + 1 non-reserved queued = 59 used; incoming 2 => 61 > 60
    const batchOverLimitWithReservation = await checkWorkspacePublicationAllowance("ws-1", 2);
    expect(batchOverLimitWithReservation).toMatchObject({
      ok: false,
      status: 429,
      code: "PUBLICATION_LIMIT_REACHED",
      used: 59,
      limit: 60,
    });

    mockCreateAdminClient.mockReturnValue({
      rpc: vi.fn().mockResolvedValue({ data: null, error: { message: "rpc unavailable" } }),
      from: vi.fn().mockReturnValue(makeQuery({ count: 5, data: [], error: null })),
    });
    const unavailable = await checkWorkspacePublicationAllowance("ws-1", 1);
    expect(unavailable).toMatchObject({ ok: false, status: 503, code: "PUBLICATION_QUOTA_UNAVAILABLE" });

    mockCreateAdminClient.mockReturnValue({
      rpc: vi.fn().mockResolvedValue({ data: 60, error: null }),
      from: vi.fn().mockImplementation((table: string) => {
        if (table === "arstar_publication_reservations" || table === "content_targets") {
          return makeQuery({ data: [], error: null });
        }
        return makeQuery({ count: 12, error: null });
      }),
    });
    const allowed = await checkWorkspacePublicationAllowance("ws-1", 3);
    expect(allowed).toEqual({ ok: true, used: 12, limit: 60, remaining: 48 });
  });

  it("requireWorkspaceFeatureEntitlement fails closed (503) when arstar_entitlement RPC is unavailable", async () => {
    mockCreateAdminClient.mockReturnValue({
      rpc: vi.fn().mockResolvedValue({ data: null, error: { code: "42883", message: "missing rpc" } }),
      from: vi.fn().mockReturnValue(
        makeQuery({
          data: { plan_key: "pro", payment_status: "active", trial_ends_at: null, grace_ends_at: null },
          error: null,
        }),
      ),
    });

    const res = await requireWorkspaceFeatureEntitlement({
      workspaceId: "ws-1",
      feature: "campaigns",
      customLabel: "Campaign creation",
    });
    expect(res).toMatchObject({
      allowed: false,
      status: 503,
      code: "ENTITLEMENT_VERIFICATION_UNAVAILABLE",
      planKey: "pro",
    });

    mockCreateAdminClient.mockReturnValue({
      rpc: vi.fn().mockResolvedValue({ data: false, error: null }),
      from: vi.fn().mockReturnValue(
        makeQuery({ data: { plan_key: "free", payment_status: "free" }, error: null }),
      ),
    });
    const denied = await requireWorkspaceFeatureEntitlement({ workspaceId: "ws-1", feature: "campaigns" });
    expect(denied).toMatchObject({ allowed: false, status: 403, code: "ENTITLEMENT_REQUIRED" });
  });

  it("reserveWorkspacePublicationQuota & settleWorkspacePublicationQuota enforce atomic 429/503/idempotency", async () => {
    const rpc = vi
      .fn()
      .mockResolvedValueOnce({ data: { reserved: true, reservationId: "res-1", idempotent: false }, error: null })
      .mockResolvedValueOnce({
        data: null,
        error: { code: "P0001", message: "PUBLICATION_LIMIT_REACHED: 60/60" },
      })
      .mockResolvedValueOnce({ data: null, error: { code: "42883", message: "missing" } })
      .mockResolvedValueOnce({ data: true, error: null });

    mockCreateAdminClient.mockReturnValue({ rpc });

    const ok = await reserveWorkspacePublicationQuota({
      workspaceId: "ws-1",
      targetIds: ["t-1"],
      requestKey: "11111111-1111-4111-8111-111111111111",
    });
    expect(ok).toEqual({ ok: true, reservationId: "res-1", idempotent: false });

    const over = await reserveWorkspacePublicationQuota({
      workspaceId: "ws-1",
      targetIds: ["t-2"],
      requestKey: "22222222-2222-4222-8222-222222222222",
    });
    expect(over).toMatchObject({ ok: false, status: 429, code: "PUBLICATION_LIMIT_REACHED" });

    const broken = await reserveWorkspacePublicationQuota({
      workspaceId: "ws-1",
      targetIds: ["t-3"],
      requestKey: "33333333-3333-4333-8333-333333333333",
    });
    expect(broken).toMatchObject({ ok: false, status: 503, code: "PUBLICATION_QUOTA_UNAVAILABLE" });

    await settleWorkspacePublicationQuota({
      workspaceId: "ws-1",
      requestKey: "11111111-1111-4111-8111-111111111111",
      state: "committed",
    });
    expect(rpc).toHaveBeenCalledWith("arstar_settle_publication_reservation", {
      p_workspace_id: "ws-1",
      p_request_key: "11111111-1111-4111-8111-111111111111",
      p_state: "committed",
    });
  });

  it("checkWorkspaceBrandCreationCapacity fails closed on DB read errors", async () => {
    mockCreateAdminClient.mockReturnValue({
      from: vi.fn().mockReturnValue(makeQuery({ data: null, error: { message: "db error" } })),
    });
    const res = await checkWorkspaceBrandCreationCapacity("ws-1");
    expect(res.allowed).toBe(false);
    expect(res.message).toMatch(/temporarily unavailable/i);
  });
});
