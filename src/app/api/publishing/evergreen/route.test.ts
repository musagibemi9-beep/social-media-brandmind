import { beforeEach, describe, expect, it, vi } from "vitest";

const { createClientMock, createAdminClientMock, requireVerifiedStepUpMock } = vi.hoisted(() => ({
  createClientMock: vi.fn(),
  createAdminClientMock: vi.fn(),
  requireVerifiedStepUpMock: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({ createClient: createClientMock }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: createAdminClientMock }));
vi.mock("@/lib/auth/require-step-up", () => ({ requireVerifiedStepUp: requireVerifiedStepUpMock }));

import { DELETE, POST } from "./route";

const CONTENT_ID = "55555555-5555-4555-8555-555555555555";
const USER_ID = "33333333-3333-4333-8333-333333333333";

describe("POST/DELETE /api/publishing/evergreen", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    requireVerifiedStepUpMock.mockResolvedValue(true);
    createClientMock.mockResolvedValue({
      auth: { getClaims: vi.fn().mockResolvedValue({ data: { claims: { sub: USER_ID } }, error: null }) },
    });
  });

  it("blocks cross-origin POST with 403", async () => {
    const res = await POST(
      new Request("https://app.example.com/api/publishing/evergreen", {
        method: "POST",
        headers: { origin: "https://evil.example", "sec-fetch-site": "cross-site", "content-type": "application/json" },
        body: JSON.stringify({ contentId: CONTENT_ID }),
      }),
    );
    expect(res.status).toBe(403);
  });

  it("returns 403 when MFA step-up is missing", async () => {
    requireVerifiedStepUpMock.mockResolvedValue(false);
    const res = await POST(
      new Request("https://app.example.com/api/publishing/evergreen", {
        method: "POST",
        headers: { origin: "https://app.example.com", "sec-fetch-site": "same-origin", "content-type": "application/json" },
        body: JSON.stringify({ contentId: CONTENT_ID }),
      }),
    );
    expect(res.status).toBe(403);
  });

  it("returns 400 on invalid contentId UUID", async () => {
    const res = await DELETE(
      new Request("https://app.example.com/api/publishing/evergreen?contentId=bad", {
        method: "DELETE",
        headers: { origin: "https://app.example.com", "sec-fetch-site": "same-origin" },
      }),
    );
    expect(res.status).toBe(400);
  });

  it("maps PERMISSION_DENIED RPC error to 403", async () => {
    createAdminClientMock.mockReturnValue({
      rpc: vi.fn().mockResolvedValue({ data: null, error: { message: "PERMISSION_DENIED: Owner/admin required." } }),
    });
    const res = await POST(
      new Request("https://app.example.com/api/publishing/evergreen", {
        method: "POST",
        headers: { origin: "https://app.example.com", "sec-fetch-site": "same-origin", "content-type": "application/json" },
        body: JSON.stringify({ contentId: CONTENT_ID, cancelQueuedTargets: true }),
      }),
    );
    expect(res.status).toBe(403);
  });

  it("cancels Evergreen loop and returns removedQueuedTargets count", async () => {
    const rpc = vi.fn().mockResolvedValue({
      data: {
        cancelled: true,
        contentId: CONTENT_ID,
        rootContentId: CONTENT_ID,
        disabledItems: 1,
        removedQueuedTargets: 2,
      },
      error: null,
    });
    createAdminClientMock.mockReturnValue({ rpc });

    const res = await POST(
      new Request("https://app.example.com/api/publishing/evergreen", {
        method: "POST",
        headers: { origin: "https://app.example.com", "sec-fetch-site": "same-origin", "content-type": "application/json" },
        body: JSON.stringify({ contentId: CONTENT_ID, cancelQueuedTargets: true }),
      }),
    );
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.ok).toBe(true);
    expect(json.removedQueuedTargets).toBe(2);
    expect(rpc).toHaveBeenCalledWith("arstar_cancel_evergreen_automation", {
      p_content_id: CONTENT_ID,
      p_actor_id: USER_ID,
      p_cancel_queued_targets: true,
    });
  });
});
