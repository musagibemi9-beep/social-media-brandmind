import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  createClientMock,
  getActiveWorkspaceMock,
  listMyWorkspacesAndBrandsMock,
  canUserPublishForBrandMock,
} = vi.hoisted(() => ({
  createClientMock: vi.fn(),
  getActiveWorkspaceMock: vi.fn(),
  listMyWorkspacesAndBrandsMock: vi.fn(),
  canUserPublishForBrandMock: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({ createClient: createClientMock }));
vi.mock("@/lib/workspaces/workspace-service", () => ({
  getActiveWorkspace: getActiveWorkspaceMock,
  listMyWorkspacesAndBrands: listMyWorkspacesAndBrandsMock,
}));
vi.mock("@/lib/publishing/publish-now-authorization", () => ({
  canUserPublishForBrand: canUserPublishForBrandMock,
}));

import { GET, PUT } from "./route";

const BRAND_ID = "11111111-1111-4111-8111-111111111111";
const WORKSPACE_ID = "22222222-2222-4222-8222-222222222222";
const USER_ID = "33333333-3333-4333-8333-333333333333";
const ACCOUNT_ID = "44444444-4444-4444-8444-444444444444";
const FOREIGN_ACCOUNT_ID = "99999999-9999-4999-8999-999999999999";

function buildSupabaseMock({
  brandStatus = "active",
  memberRole = "admin",
  ownedAccounts = [
    {
      id: ACCOUNT_ID,
      status: "connected",
      token_expires_at: new Date(Date.now() + 86_400_000).toISOString(),
      refresh_token_encrypted: null,
      refresh_token_expires_at: null,
      metadata: {},
    },
  ],
}: {
  brandStatus?: string;
  memberRole?: string;
  ownedAccounts?: Array<Record<string, unknown>>;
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
                maybeSingle: async () => ({ data: { role: memberRole }, error: null }),
              }),
            }),
          }),
        };
      }
      if (table === "social_accounts") {
        return {
          select: () => ({
            eq: () => ({
              in: async () => ({ data: ownedAccounts, error: null }),
            }),
          }),
        };
      }
      if (table === "arstar_brand_publishing_queues") {
        return {
          upsert: (payload: Record<string, unknown>) => ({
            select: () => ({
              single: async () => ({ data: payload, error: null }),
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

describe("GET /api/publishing/queue-settings", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    listMyWorkspacesAndBrandsMock.mockResolvedValue([]);
    getActiveWorkspaceMock.mockResolvedValue({
      id: WORKSPACE_ID,
      brands: [{ id: BRAND_ID, status: "active" }],
    });
  });

  it("returns 401 when unauthenticated", async () => {
    createClientMock.mockResolvedValue({
      auth: { getClaims: vi.fn().mockResolvedValue({ data: { claims: null }, error: null }) },
    });
    const res = await GET(new Request("https://app.example.com/api/publishing/queue-settings"));
    expect(res.status).toBe(401);
  });

  it("returns 404 when brand is archived or inaccessible", async () => {
    createClientMock.mockResolvedValue({
      auth: { getClaims: vi.fn().mockResolvedValue({ data: { claims: { sub: USER_ID } }, error: null }) },
    });
    getActiveWorkspaceMock.mockResolvedValue({
      id: WORKSPACE_ID,
      brands: [{ id: BRAND_ID, status: "archived" }],
    });
    const res = await GET(new Request(`https://app.example.com/api/publishing/queue-settings?brandId=${BRAND_ID}`));
    expect(res.status).toBe(404);
  });
});

describe("PUT /api/publishing/queue-settings", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    canUserPublishForBrandMock.mockResolvedValue(true);
  });

  it("rejects cross-origin requests with 403", async () => {
    const res = await PUT(
      new Request("https://app.example.com/api/publishing/queue-settings", {
        method: "PUT",
        headers: { origin: "https://evil.example", "sec-fetch-site": "cross-site", "content-type": "application/json" },
        body: JSON.stringify({ brandId: BRAND_ID }),
      }),
    );
    expect(res.status).toBe(403);
  });

  it("rejects workspace members without owner/admin role with 403", async () => {
    canUserPublishForBrandMock.mockReturnValue(false);
    createClientMock.mockResolvedValue(buildSupabaseMock({ memberRole: "member" }));

    const res = await PUT(
      new Request("https://app.example.com/api/publishing/queue-settings", {
        method: "PUT",
        headers: { origin: "https://app.example.com", "sec-fetch-site": "same-origin", "content-type": "application/json" },
        body: JSON.stringify({ brandId: BRAND_ID, timezone: "Africa/Kampala", slotDays: [1, 3], slotTimes: ["09:00"] }),
      }),
    );
    expect(res.status).toBe(403);
  });

  it("rejects invalid brandId with 400 and archived brands with 409", async () => {
    createClientMock.mockResolvedValue(buildSupabaseMock({ brandStatus: "archived" }));

    const badBrand = await PUT(
      new Request("https://app.example.com/api/publishing/queue-settings", {
        method: "PUT",
        headers: { origin: "https://app.example.com", "sec-fetch-site": "same-origin", "content-type": "application/json" },
        body: JSON.stringify({ brandId: "not-a-uuid", timezone: "Africa/Kampala" }),
      }),
    );
    expect(badBrand.status).toBe(400);

    const archived = await PUT(
      new Request("https://app.example.com/api/publishing/queue-settings", {
        method: "PUT",
        headers: { origin: "https://app.example.com", "sec-fetch-site": "same-origin", "content-type": "application/json" },
        body: JSON.stringify({ brandId: BRAND_ID, timezone: "Africa/Kampala" }),
      }),
    );
    expect(archived.status).toBe(409);
  });

  it("normalizes invalid timezone to default and strips non-owned or expired defaultAccountIds", async () => {
    createClientMock.mockResolvedValue(
      buildSupabaseMock({
        ownedAccounts: [
          {
            id: ACCOUNT_ID,
            status: "connected",
            token_expires_at: new Date(Date.now() + 86_400_000).toISOString(),
            refresh_token_encrypted: null,
            refresh_token_expires_at: null,
            metadata: {},
          },
          {
            id: FOREIGN_ACCOUNT_ID,
            status: "expired",
            token_expires_at: "2025-01-01T00:00:00.000Z",
            refresh_token_encrypted: null,
            refresh_token_expires_at: null,
            metadata: {},
          },
        ],
      }),
    );

    const res = await PUT(
      new Request("https://app.example.com/api/publishing/queue-settings", {
        method: "PUT",
        headers: { origin: "https://app.example.com", "sec-fetch-site": "same-origin", "content-type": "application/json" },
        body: JSON.stringify({
          brandId: BRAND_ID,
          timezone: "Mars/Olympus",
          slotDays: [1, 3, 5],
          slotTimes: ["09:00"],
          defaultAccountIds: [ACCOUNT_ID, FOREIGN_ACCOUNT_ID, "not-a-uuid"],
          evergreenEnabled: true,
        }),
      }),
    );
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.config.timezone).toBe("Africa/Kampala");
    expect(json.config.defaultAccountIds).toEqual([ACCOUNT_ID]);
    expect(json.nextSlots.length).toBeGreaterThan(0);
  });
});
