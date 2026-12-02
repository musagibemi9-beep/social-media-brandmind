import assert from "node:assert/strict";
import { beforeEach, describe, it, vi } from "vitest";

const {
  mockCreateAdminClient,
  mockLoadMcpWorkspaceScope,
  mockListOpenOperationalEvents,
  mockResolveOperationalEvent,
  mockReconcileContentPublishingState,
} = vi.hoisted(() => ({
  mockCreateAdminClient: vi.fn(),
  mockLoadMcpWorkspaceScope: vi.fn(),
  mockListOpenOperationalEvents: vi.fn(),
  mockResolveOperationalEvent: vi.fn(),
  mockReconcileContentPublishingState: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: mockCreateAdminClient }));
vi.mock("@/lib/mcp/ai-actions", () => ({ loadMcpWorkspaceScope: mockLoadMcpWorkspaceScope }));
vi.mock("@/lib/social/social-token-crypto", () => ({ decryptSocialToken: vi.fn() }));
vi.mock("@/lib/analytics/social-performance", () => ({
  getLatestSocialPerformance: vi.fn(),
  getSocialAnalyticsHealth: vi.fn(),
  getTopContentPerformance: vi.fn(),
  syncSocialPostPerformance: vi.fn(),
}));
vi.mock("@/lib/operations/monitoring", () => ({
  listOpenOperationalEvents: mockListOpenOperationalEvents,
  resolveOperationalEvent: mockResolveOperationalEvent,
}));
vi.mock("@/lib/publishing/reconcile-content-state", () => ({
  reconcileContentPublishingState: mockReconcileContentPublishingState,
}));

import {
  cancelMcpSchedule,
  deleteMcpContent,
  getMcpAttentionItems,
  updateMcpContent,
} from "./product-actions";

type TableResponder = (state: {
  op: "select" | "update" | "delete";
  values?: unknown;
  filters: Array<{ kind: string; col?: string; val?: unknown }>;
  singleMode: "maybeSingle" | "many";
}) => Promise<{ data: unknown; error: { message: string } | null }>;

type RpcResponder = (fn: string, args: unknown) => Promise<{ data: unknown; error: { message: string; code?: string } | null }>;

function makeAdminMock(handlers: Record<string, TableResponder>, rpcResponder?: RpcResponder) {
  return {
    rpc(fn: string, args: unknown) {
      if (!rpcResponder) throw new Error(`Unexpected RPC call: ${fn}`);
      return rpcResponder(fn, args);
    },
    from(table: string) {
      const state: {
        op: "select" | "update" | "delete";
        values?: unknown;
        filters: Array<{ kind: string; col?: string; val?: unknown }>;
        singleMode: "maybeSingle" | "many";
      } = {
        op: "select",
        filters: [],
        singleMode: "many",
      };

      const run = () => {
        const responder = handlers[table];
        if (!responder) throw new Error(`Unexpected table query: ${table}`);
        return responder(state);
      };

      const chain = {
        select() {
          return chain;
        },
        update(values: unknown) {
          state.op = "update";
          state.values = values;
          return chain;
        },
        delete() {
          state.op = "delete";
          return chain;
        },
        eq(col: string, val: unknown) {
          state.filters.push({ kind: "eq", col, val });
          return chain;
        },
        in(col: string, val: unknown) {
          state.filters.push({ kind: "in", col, val });
          return chain;
        },
        or(expr: string) {
          state.filters.push({ kind: "or", val: expr });
          return chain;
        },
        is(col: string, val: unknown) {
          state.filters.push({ kind: "is", col, val });
          return chain;
        },
        order() {
          return chain;
        },
        limit() {
          return chain;
        },
        maybeSingle() {
          state.singleMode = "maybeSingle";
          return run();
        },
        then<TResult1 = { data: unknown; error: { message: string } | null }, TResult2 = never>(
          onfulfilled?: ((value: { data: unknown; error: { message: string } | null }) => TResult1 | PromiseLike<TResult1>) | null,
          onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
        ) {
          return run().then(onfulfilled, onrejected);
        },
      };

      return chain;
    },
  };
}

describe("MCP product-actions needs_review and history locks", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockLoadMcpWorkspaceScope.mockResolvedValue([
      {
        id: "ws-1",
        brands: [{ id: "brand-1", name: "Acme" }],
      },
    ]);
    mockListOpenOperationalEvents.mockResolvedValue([]);
    mockResolveOperationalEvent.mockResolvedValue(undefined);
    mockReconcileContentPublishingState.mockResolvedValue(undefined);
  });

  it("surfaces needs_review targets and summary counts in getMcpAttentionItems", async () => {
    let targetStatusFilter: unknown = null;
    mockCreateAdminClient.mockReturnValue(makeAdminMock({
      content_items: async () => ({
        data: [{ id: "content-1", brand_id: "brand-1", title: "Launch update", status: "needs_review" }],
        error: null,
      }),
      content_targets: async (state) => {
        targetStatusFilter = state.filters.find((f) => f.kind === "in" && f.col === "status")?.val;
        return {
          data: [
            {
              id: "target-1",
              content_id: "content-1",
              social_account_id: "acct-1",
              status: "needs_review",
              scheduled_at: "2026-11-29T12:00:00.000Z",
              last_error: "TikTok video is still processing.",
              attempt_count: 1,
              updated_at: "2026-11-29T12:05:00.000Z",
              provider_post_id: null,
              published_at: null,
            },
          ],
          error: null,
        };
      },
      social_accounts: async () => ({
        data: [
          {
            id: "acct-1",
            brand_id: "brand-1",
            platform: "tiktok",
            account_name: "Acme TikTok",
            username: "acmetiktok",
            status: "connected",
            last_error: null,
            token_expires_at: "2026-12-15T00:00:00.000Z",
            refresh_token_encrypted: "enc",
            refresh_token_expires_at: "2027-02-01T00:00:00.000Z",
            updated_at: "2026-11-29T10:00:00.000Z",
            scopes: ["video.publish", "video.list"],
            metadata: {},
          },
        ],
        error: null,
      }),
      operational_heartbeats: async () => ({
        data: [],
        error: null,
      }),
    }));

    const attention = await getMcpAttentionItems("user-1", { brandId: "brand-1" });
    assert.deepEqual(targetStatusFilter, ["failed", "publishing", "needs_review"]);
    assert.equal(attention.publishingTargets.length, 1);
    assert.equal(attention.publishingTargets[0].recovery.action, "inspect_stuck_publish");
    assert.match(attention.publishingTargets[0].recovery.reason, /manual platform verification/i);
    assert.equal(attention.summary.needsReviewTargets, 1);
    assert.equal(attention.summary.stuckPublishingTargets, 1);
    assert.equal(attention.summary.failedOrPublishingTargets, 1);
  });

  it("delegates updateMcpContent to update_editable_content_item and maps CONTENT_HISTORY_LOCKED", async () => {
    let directTableUpdate = false;
    let rpcArgs: unknown = null;
    mockCreateAdminClient.mockReturnValue(makeAdminMock(
      {
        content_items: async (state) => {
          if (state.op === "update") directTableUpdate = true;
          return {
            data: { id: "content-1", brand_id: "brand-1", title: "Locked post", status: "needs_review" },
            error: null,
          };
        },
      },
      async (fn, args) => {
        assert.equal(fn, "update_editable_content_item");
        rpcArgs = args;
        return {
          data: null,
          error: { code: "23514", message: "CONTENT_HISTORY_LOCKED: published, active, or attempted posts cannot be modified." },
        };
      },
    ));

    await assert.rejects(
      () => updateMcpContent("user-1", { contentId: "content-1", title: "Rewritten" }),
      /publishing history/i,
    );
    assert.equal(directTableUpdate, false);
    assert.deepEqual(rpcArgs, {
      p_content_id: "content-1",
      p_actor_id: "user-1",
      p_expected_brand_id: "brand-1",
      p_updates: { title: "Rewritten" },
    });
  });

  it("delegates deleteMcpContent to delete_safe_content_item and maps CONTENT_DELETE_BLOCKED", async () => {
    let directTableDelete = false;
    let rpcArgs: unknown = null;
    mockCreateAdminClient.mockReturnValue(makeAdminMock(
      {
        content_items: async (state) => {
          if (state.op === "delete") directTableDelete = true;
          return {
            data: { id: "content-1", brand_id: "brand-1", title: "Unverified post", status: "needs_review" },
            error: null,
          };
        },
      },
      async (fn, args) => {
        assert.equal(fn, "delete_safe_content_item");
        rpcArgs = args;
        return {
          data: null,
          error: { code: "23514", message: "CONTENT_DELETE_BLOCKED: active or unverified publishing posts cannot be deleted until resolved." },
        };
      },
    ));

    await assert.rejects(
      () => deleteMcpContent("user-1", { contentId: "content-1" }),
      /active or unverified publishing attempt/i,
    );
    assert.equal(directTableDelete, false);
    assert.deepEqual(rpcArgs, {
      p_content_id: "content-1",
      p_actor_id: "user-1",
    });
  });

  it("blocks cancelMcpSchedule on needs_review targets and delegates parent state to reconcileContentPublishingState", async () => {
    mockCreateAdminClient.mockReturnValue(makeAdminMock({
      content_targets: async () => ({
        data: {
          id: "target-review",
          content_id: "content-1",
          social_account_id: "acct-1",
          status: "needs_review",
          scheduled_at: null,
          published_at: null,
          provider_post_id: null,
          last_error: "Uncertain outcome",
          attempt_count: 1,
          created_at: "2026-11-29T10:00:00.000Z",
          updated_at: "2026-11-29T10:05:00.000Z",
        },
        error: null,
      }),
      content_items: async () => ({
        data: { id: "content-1", brand_id: "brand-1", title: "Post", status: "needs_review" },
        error: null,
      }),
    }));

    await assert.rejects(
      () => cancelMcpSchedule("user-1", { targetId: "target-review" }),
      /Only a queued destination can be canceled/i,
    );

    let resetContentToDraft = false;
    mockCreateAdminClient.mockReturnValue(makeAdminMock({
      content_targets: async (state) => {
        if (state.op === "update") {
          return {
            data: {
              id: "target-queued",
              content_id: "content-1",
              social_account_id: "acct-2",
              status: "canceled",
              scheduled_at: null,
            },
            error: null,
          };
        }
        return {
          data: {
            id: "target-queued",
            content_id: "content-1",
            social_account_id: "acct-2",
            status: "queued",
            scheduled_at: "2026-12-01T10:00:00.000Z",
            published_at: null,
            provider_post_id: null,
            last_error: null,
            attempt_count: 0,
            created_at: "2026-11-29T10:00:00.000Z",
            updated_at: "2026-11-29T10:01:00.000Z",
          },
          error: null,
        };
      },
      content_items: async (state) => {
        if (state.op === "update") {
          resetContentToDraft = true;
          return { data: null, error: null };
        }
        return {
          data: { id: "content-1", brand_id: "brand-1", title: "Post", status: "needs_review" },
          error: null,
        };
      },
    }));

    const canceled = await cancelMcpSchedule("user-1", { targetId: "target-queued" });
    assert.equal(canceled.canceled, true);
    assert.equal(resetContentToDraft, false);
    assert.deepEqual(mockReconcileContentPublishingState.mock.calls, [["content-1"]]);
  });
});
