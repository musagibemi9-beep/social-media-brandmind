import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  createClientMock,
  createAdminClientMock,
  requireVerifiedStepUpMock,
  canUserPublishForBrandMock,
  checkWorkspacePublicationAllowanceMock,
  reconcileContentPublishingStateMock,
} = vi.hoisted(() => ({
  createClientMock: vi.fn(),
  createAdminClientMock: vi.fn(),
  requireVerifiedStepUpMock: vi.fn(),
  canUserPublishForBrandMock: vi.fn(),
  checkWorkspacePublicationAllowanceMock: vi.fn(),
  reconcileContentPublishingStateMock: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({ createClient: createClientMock }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: createAdminClientMock }));
vi.mock("@/lib/auth/require-step-up", () => ({ requireVerifiedStepUp: requireVerifiedStepUpMock }));
vi.mock("@/lib/publishing/publish-now-authorization", () => ({ canUserPublishForBrand: canUserPublishForBrandMock }));
vi.mock("@/lib/billing/entitlements", () => ({ checkWorkspacePublicationAllowance: checkWorkspacePublicationAllowanceMock }));
vi.mock("@/lib/publishing/reconcile-content-state", () => ({ reconcileContentPublishingState: reconcileContentPublishingStateMock }));

import { DELETE, POST } from "./route";

const BRAND_ID = "11111111-1111-4111-8111-111111111111";
const WORKSPACE_ID = "22222222-2222-4222-8222-222222222222";
const USER_ID = "33333333-3333-4333-8333-333333333333";
const ACCOUNT_ID = "44444444-4444-4444-8444-444444444444";
const CONTENT_ID = "55555555-5555-4555-8555-555555555555";
const TARGET_ID = "66666666-6666-4666-8666-666666666666";

function buildClient({
  brandStatus = "active",
  accountOverrides = {},
  insertResult = { data: [{ id: TARGET_ID }], error: null as { message: string; code?: string } | null },
  deleteResult = { data: [{ id: TARGET_ID, content_id: CONTENT_ID }], error: null as { message: string } | null },
} = {}) {
  return {
    auth: { getClaims: vi.fn().mockResolvedValue({ data: { claims: { sub: USER_ID } }, error: null }) },
    from: vi.fn().mockImplementation((table: string) => {
      if (table === "content_items") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: {
                  id: CONTENT_ID,
                  brand_id: BRAND_ID,
                  status: "draft",
                  caption: "Valid caption",
                  media_urls: [],
                  brands: {
                    workspace_id: WORKSPACE_ID,
                    status: brandStatus,
                    workspaces: { owner_id: USER_ID },
                  },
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
        };
      }
      if (table === "content_targets") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: {
                  id: TARGET_ID,
                  content_id: CONTENT_ID,
                  status: "queued",
                  published_at: null,
                  provider_post_id: null,
                  content_items: {
                    brand_id: BRAND_ID,
                    brands: {
                      workspace_id: WORKSPACE_ID,
                      status: brandStatus,
                      workspaces: { owner_id: USER_ID },
                    },
                  },
                },
                error: null,
              }),
            }),
          }),
          insert: () => ({ select: async () => insertResult }),
          delete: () => ({
            eq: () => ({
              eq: () => ({
                is: () => ({
                  is: () => ({
                    select: async () => deleteResult,
                  }),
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

describe("POST/DELETE /api/content-targets", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    requireVerifiedStepUpMock.mockResolvedValue(true);
    canUserPublishForBrandMock.mockReturnValue(true);
    checkWorkspacePublicationAllowanceMock.mockResolvedValue({ ok: true, used: 1, limit: 100 });
    reconcileContentPublishingStateMock.mockResolvedValue(undefined);
    createAdminClientMock.mockReturnValue({
      rpc: vi.fn().mockResolvedValue({ error: null }),
    });
  });

  it("blocks cross-origin POST and DELETE with 403", async () => {
    const postRes = await POST(
      new Request("https://app.example.com/api/content-targets", {
        method: "POST",
        headers: { origin: "https://evil.example", "sec-fetch-site": "cross-site", "content-type": "application/json" },
        body: JSON.stringify({}),
      }),
    );
    expect(postRes.status).toBe(403);

    const delRes = await DELETE(
      new Request(`https://app.example.com/api/content-targets?targetId=${TARGET_ID}`, {
        method: "DELETE",
        headers: { origin: "https://evil.example", "sec-fetch-site": "cross-site" },
      }),
    );
    expect(delRes.status).toBe(403);
  });

  it("blocks archived brands with 409", async () => {
    createClientMock.mockResolvedValue(buildClient({ brandStatus: "archived" }));
    const res = await POST(
      new Request("https://app.example.com/api/content-targets", {
        method: "POST",
        headers: { origin: "https://app.example.com", "sec-fetch-site": "same-origin", "content-type": "application/json" },
        body: JSON.stringify({
          contentId: CONTENT_ID,
          socialAccountIds: [ACCOUNT_ID],
          scheduledAt: new Date(Date.now() + 86_400_000).toISOString(),
        }),
      }),
    );
    expect(res.status).toBe(409);
  });

  it("rejects member RBAC on POST and DELETE with 403", async () => {
    canUserPublishForBrandMock.mockReturnValue(false);
    createClientMock.mockResolvedValue(buildClient());
    const postRes = await POST(
      new Request("https://app.example.com/api/content-targets", {
        method: "POST",
        headers: { origin: "https://app.example.com", "sec-fetch-site": "same-origin", "content-type": "application/json" },
        body: JSON.stringify({
          contentId: CONTENT_ID,
          socialAccountIds: [ACCOUNT_ID],
          scheduledAt: new Date(Date.now() + 86_400_000).toISOString(),
        }),
      }),
    );
    expect(postRes.status).toBe(403);

    const delRes = await DELETE(
      new Request(`https://app.example.com/api/content-targets?targetId=${TARGET_ID}`, {
        method: "DELETE",
        headers: { origin: "https://app.example.com", "sec-fetch-site": "same-origin" },
      }),
    );
    expect(delRes.status).toBe(403);
  });

  it("rejects expired refresh token on destination account with 409", async () => {
    createClientMock.mockResolvedValue(
      buildClient({
        accountOverrides: {
          token_expires_at: "2025-01-01T00:00:00.000Z",
          refresh_token_encrypted: "enc",
          refresh_token_expires_at: "2025-02-01T00:00:00.000Z",
        },
      }),
    );
    const res = await POST(
      new Request("https://app.example.com/api/content-targets", {
        method: "POST",
        headers: { origin: "https://app.example.com", "sec-fetch-site": "same-origin", "content-type": "application/json" },
        body: JSON.stringify({
          contentId: CONTENT_ID,
          socialAccountIds: [ACCOUNT_ID],
          scheduledAt: new Date(Date.now() + 86_400_000).toISOString(),
        }),
      }),
    );
    expect(res.status).toBe(409);
  });

  it("enforces target-month publication quota and inserts valid targets cleanly", async () => {
    createClientMock.mockResolvedValue(buildClient());
    checkWorkspacePublicationAllowanceMock.mockResolvedValueOnce({
      ok: false,
      status: 429,
      code: "PUBLICATION_LIMIT_REACHED",
      used: 15,
      limit: 15,
      message: "Limit reached for target month",
    });

    const quotaRes = await POST(
      new Request("https://app.example.com/api/content-targets", {
        method: "POST",
        headers: { origin: "https://app.example.com", "sec-fetch-site": "same-origin", "content-type": "application/json" },
        body: JSON.stringify({
          contentId: CONTENT_ID,
          socialAccountIds: [ACCOUNT_ID],
          scheduledAt: new Date(Date.now() + 86_400_000).toISOString(),
        }),
      }),
    );
    expect(quotaRes.status).toBe(429);

    const okRes = await POST(
      new Request("https://app.example.com/api/content-targets", {
        method: "POST",
        headers: { origin: "https://app.example.com", "sec-fetch-site": "same-origin", "content-type": "application/json" },
        body: JSON.stringify({
          contentId: CONTENT_ID,
          socialAccountIds: [ACCOUNT_ID],
          scheduledAt: new Date(Date.now() + 86_400_000).toISOString(),
        }),
      }),
    );
    expect(okRes.status).toBe(201);
  });
});
