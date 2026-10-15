import { afterEach, describe, expect, it, vi } from "vitest";
import { BraveResearchBackend, getResearchBackend } from "./research-backend";

describe("BraveResearchBackend", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("retrieves web results with source URLs and snippets", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      web: { results: [
        { title: "Research result", url: "https://example.com/article", description: "Evidence snippet" },
        { title: "Unsafe result", url: "javascript:alert(1)", description: "Should be excluded" },
      ] },
    }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const backend = new BraveResearchBackend("test-key");

    const results = await backend.search("brand audience research");

    expect(results).toHaveLength(1);
    expect(results[0].title).toBe("Research result");
    expect(results[0].url).toBe("https://example.com/article");
    expect(fetchMock.mock.calls[0][0].toString()).toContain("brand+audience+research");
  });

  it("does not call hosted search by default, even if a key exists", () => {
    vi.stubEnv("BRAVE_SEARCH_API_KEY", "test-key");
    vi.stubEnv("BRANDMIND_ENABLE_FREE_WEB_RESEARCH", "false");
    expect(getResearchBackend()).toBeUndefined();
  });

  it("requires explicit opt-in before configuring hosted search", () => {
    vi.stubEnv("BRAVE_SEARCH_API_KEY", "test-key");
    vi.stubEnv("BRANDMIND_ENABLE_FREE_WEB_RESEARCH", "true");
    expect(getResearchBackend()).toBeInstanceOf(BraveResearchBackend);
  });

  it("does not configure research without a key", () => {
    vi.stubEnv("BRAVE_SEARCH_API_KEY", "");
    vi.stubEnv("BRANDMIND_ENABLE_FREE_WEB_RESEARCH", "true");
    expect(getResearchBackend()).toBeUndefined();
  });
});
