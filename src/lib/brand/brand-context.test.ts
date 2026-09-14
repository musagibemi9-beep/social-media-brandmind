import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getClaims: vi.fn(),
  from: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({
    auth: { getClaims: mocks.getClaims },
    from: mocks.from,
  })),
}));

import { buildBrandContext } from "./brand-context";

describe("buildBrandContext", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getClaims.mockResolvedValue({ data: { claims: { sub: "user-1" } }, error: null });
  });

  it("queries only approved knowledge and maps it into the context", async () => {
    const brandQuery = {
      eq: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValue({
        data: {
          id: "brand-1",
          name: "Maple",
          website_url: "https://example.com",
          mission: "Mission",
          vision: null,
          audience: null,
          positioning: null,
          tone_of_voice: null,
          values: [],
          content_pillars: [],
          preferred_vocabulary: [],
          prohibited_vocabulary: [],
        },
        error: null,
      }),
    };
    const identityQuery = {
      eq: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
    };
    const knowledgeQuery = {
      eq: vi.fn().mockReturnThis(),
      order: vi.fn().mockReturnThis(),
    };
    knowledgeQuery.order.mockImplementationOnce(() => knowledgeQuery);
    knowledgeQuery.order.mockResolvedValue({
      data: [{ id: "k1", title: "Fact", knowledge_type: "about", content: "Fact", source_url: "https://example.com", source_type: "website", review_status: "approved" }],
      error: null,
    });

    mocks.from.mockReturnValueOnce({ select: vi.fn().mockReturnValue(brandQuery) });
    mocks.from.mockReturnValueOnce({ select: vi.fn().mockReturnValue(identityQuery) });
    mocks.from.mockReturnValueOnce({ select: vi.fn().mockReturnValue(knowledgeQuery) });

    const context = await buildBrandContext("brand-1");

    expect(knowledgeQuery.eq).toHaveBeenCalledWith("review_status", "approved");
    expect(context.knowledge).toEqual([{ id: "k1", title: "Fact", knowledge_type: "about", content: "Fact", source_url: "https://example.com", source_type: "website", review_status: "approved" }]);
  });
});
