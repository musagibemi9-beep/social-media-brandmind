import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  createClientMock,
  createAdminClientMock,
  requireVerifiedStepUpMock,
  canUserPublishForBrandMock,
  checkWorkspacePublicationAllowanceMock,
} = vi.hoisted(() => ({
  createClientMock: vi.fn(),
  createAdminClientMock: vi.fn(),
  requireVerifiedStepUpMock: vi.fn(),
  canUserPublishForBrandMock: vi.fn(),
  checkWorkspacePublicationAllowanceMock: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({ createClient: createClientMock }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: createAdminClientMock }));
vi.mock("@/lib/auth/require-step-up", () => ({ requireVerifiedStepUp: requireVerifiedStepUpMock }));
vi.mock("@/lib/publishing/publish-now-authorization", () => ({ canUserPublishForBrand: canUserPublishForBrandMock }));
vi.mock("@/lib/billing/entitlements", () => ({
  checkWorkspacePublicationAllowance: checkWorkspacePublicationAllowanceMock,
}));

import { POST } from "./route";

const BRAND_ID = "11111111-1111-4111-8111-111111111111";
const WORKSPACE_ID = "22222222-2222-4222-8222-222222222222";
const USER_ID = "33333333-3333-4333-8333-333333333333";
const ACCOUNT_ID = "44444444-4444-4444-8444-444444444444";
const CONTENT_ID = "55555555-5555-4555-8555-555555555555";

function buildSupabaseMock({
  brandStatus = "active",
  accountOverrides = {},
}: {
  brandStatus?: string;
  accountOverrides?: Record<string, unknown>;
} = {}) {
  return {
    auth: { getClaims: vi.fn().mockResolvedValue({ data: { claims: { sub: USER_ID } }, error: null }) },
    from: vi.fn().mockImplementation((table: string) => {
      if (table === "brands") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: {
                  id: BRAND_ID,
                  workspace_id: WORKSPACE_ID,
                  status: brandStatus,
                  workspaces: { owner_id: USER_ID },
                },
                error: null,
              }),
            }),
          }),
        };
      }
      if (table === "workspace_members") {
        return {
          select: () => ({
            eq: () => ({
              eq: () => ({
                maybeSingle: async () => ({ data: { role: "admin" }, error: null }),
              }),
            }),
          }),
        };
      }
      if (table === "social_accounts") {
        return {
          select: () => ({
            eq: () => ({
              in: async () => ({
                data: [
                  {
                    id: ACCOUNT_ID,
                    brand_id: BRAND_ID,
                    platform: "linkedin",
                    status: "connected",
                    account_name: "Arstar LinkedIn",
                    username: "arstar",
                    token_expires_at: new Date(Date.now() + 86_400_000).toISOString(),
                    refresh_token_encrypted: null,
                    refresh_token_expires_at: null,
                    metadata: {},
                    ...accountOverrides,
                  },
                ],
                error: null,
              }),
            }),
          }),
        };
      }
      if (table === "arstar_brand_publishing_queues") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: {
                  timezone: "Africa/Kampala",
                  slot_days: [1, 2, 3, 4, 5, 6, 7],
                  slot_times: ["09:00", "15:00"],
                  evergreen_enabled: false,
                  evergreen_cooldown_days: 21,
                },
                error: null,
              }),
            }),
          }),
        };
      }
      if (table === "content_targets") {
        return {
          select: () => ({
            eq: () => ({
              eq: () => ({
                not: () => ({
                  limit: async () => ({ data: [], error: null }),
                }),
              }),
            }),
          }),
        };
      }
      return {};
    }),
  };
}

function buildAdminRpcMock(
  rpcResult: { data: unknown; error: { message: string; code?: string } | null } = {
    data: {
      contentId: CONTENT_ID,
      scheduledAt: "2026-12-10T09:00:00.000Z",
      targetIds: ["66666666-6666-4666-8666-666666666666"],
      evergreenEnabled: false,
      evergreenRemainingCycles: 0,
    },
    error: null,
  },
) {
  return {
    rpc: vi.fn().mockResolvedValue(rpcResult),
  };
}

describe("POST /api/publishing/queue-next", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    requireVerifiedStepUpMock.mockResolvedValue(true);
    canUserPublishForBrandMock.mockReturnValue(true);
    checkWorkspacePublicationAllowanceMock.mockResolvedValue({ ok: true, used: 1, limit: 100 });
    createClientMock.mockResolvedValue(buildSupabaseMock());
    createAdminClientMock.mockReturnValue(buildAdminRpcMock());
  });

  it("blocks cross-origin POST with 403", async () => {
    const res = await POST(
      new Request("https://app.example.com/api/publishing/queue-next", {
        method: "POST",
        headers: { origin: "https://attacker.example", "sec-fetch-site": "cross-site", "content-type": "application/json" },
        body: JSON.stringify({}),
      }),
    );
    expect(res.status).toBe(403);
  });

  it("requires explicit destinations (never falls back to all brand accounts)", async () => {
    const res = await POST(
      new Request("https://app.example.com/api/publishing/queue-next", {
        method: "POST",
        headers: { origin: "https://app.example.com", "sec-fetch-site": "same-origin", "content-type": "application/json" },
        body: JSON.stringify({
          newContent: { brandId: BRAND_ID, title: "Hello", caption: "World" },
          socialAccountIds: [],
        }),
      }),
    );
    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.code).toBe("EXPLICIT_DESTINATIONS_REQUIRED");
  });

  it("returns 403 when member without publish role calls queue-next", async () => {
    canUserPublishForBrandMock.mockReturnValue(false);
    const res = await POST(
      new Request("https://app.example.com/api/publishing/queue-next", {
        method: "POST",
        headers: { origin: "https://app.example.com", "sec-fetch-site": "same-origin", "content-type": "application/json" },
        body: JSON.stringify({
          newContent: { brandId: BRAND_ID, title: "Hello", caption: "World" },
          socialAccountIds: [ACCOUNT_ID],
        }),
      }),
    );
    expect(res.status).toBe(403);
  });

  it("returns 409 when account refresh token is expired", async () => {
    createClientMock.mockResolvedValue(
      buildSupabaseMock({
        accountOverrides: {
          token_expires_at: "2025-01-01T00:00:00.000Z",
          refresh_token_encrypted: "enc",
          refresh_token_expires_at: "2025-06-01T00:00:00.000Z",
        },
      }),
    );
    const res = await POST(
      new Request("https://app.example.com/api/publishing/queue-next", {
        method: "POST",
        headers: { origin: "https://app.example.com", "sec-fetch-site": "same-origin", "content-type": "application/json" },
        body: JSON.stringify({
          newContent: { brandId: BRAND_ID, title: "Hello", caption: "World" },
          socialAccountIds: [ACCOUNT_ID],
        }),
      }),
    );
    expect(res.status).toBe(409);
  });

  it("returns 429 when target-month publication quota is exceeded", async () => {
    checkWorkspacePublicationAllowanceMock.mockResolvedValue({
      ok: false,
      status: 429,
      code: "PUBLICATION_LIMIT_REACHED",
      used: 15,
      limit: 15,
      message: "Monthly quota reached",
    });
    const res = await POST(
      new Request("https://app.example.com/api/publishing/queue-next", {
        method: "POST",
        headers: { origin: "https://app.example.com", "sec-fetch-site": "same-origin", "content-type": "application/json" },
        body: JSON.stringify({
          newContent: { brandId: BRAND_ID, title: "Hello", caption: "World" },
          socialAccountIds: [ACCOUNT_ID],
        }),
      }),
    );
    expect(res.status).toBe(429);
    const json = await res.json();
    expect(json.code).toBe("PUBLICATION_LIMIT_REACHED");
  });

  it("maps concurrent QUEUE_SLOTS_EXHAUSTED / CONTENT_ALREADY_QUEUED RPC errors to 409", async () => {
    createAdminClientMock.mockReturnValue(
      buildAdminRpcMock({
        data: null,
        error: { message: "CONTENT_ALREADY_QUEUED: Post already scheduled." },
      }),
    );
    const res = await POST(
      new Request("https://app.example.com/api/publishing/queue-next", {
        method: "POST",
        headers: { origin: "https://app.example.com", "sec-fetch-site": "same-origin", "content-type": "application/json" },
        body: JSON.stringify({
          newContent: { brandId: BRAND_ID, title: "Hello", caption: "World" },
          socialAccountIds: [ACCOUNT_ID],
        }),
      }),
    );
    expect(res.status).toBe(409);
  });

  it("creates draft + targets atomically via arstar_queue_content_atomic", async () => {
    const admin = buildAdminRpcMock();
    createAdminClientMock.mockReturnValue(admin);
    const res = await POST(
      new Request("https://app.example.com/api/publishing/queue-next", {
        method: "POST",
        headers: { origin: "https://app.example.com", "sec-fetch-site": "same-origin", "content-type": "application/json" },
        body: JSON.stringify({
          newContent: { brandId: BRAND_ID, title: "Atomic post", caption: "Caption body" },
          socialAccountIds: [ACCOUNT_ID],
        }),
      }),
    );
    expect(res.status).toBe(201);
    const json = await res.json();
    expect(json.contentId).toBe(CONTENT_ID);
    expect(json.scheduledAt).toBe("2026-12-10T09:00:00.000Z");
    expect(admin.rpc).toHaveBeenCalledWith(
      "arstar_queue_content_atomic",
      expect.objectContaining({
        p_brand_id: BRAND_ID,
        p_actor_id: USER_ID,
        p_account_ids: [ACCOUNT_ID],
      }),
    );
  });
});
