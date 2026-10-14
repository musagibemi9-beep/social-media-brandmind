import { describe, expect, it, vi } from "vitest";
import { GeminiProvider, getAiProvider } from "@/lib/ai/ai-provider";

describe("AI provider", () => {
  it("requires a server-side API key", () => {
    const original = process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_API_KEY;
    expect(() => getAiProvider()).toThrow("AI is not configured");
    if (original) process.env.GEMINI_API_KEY = original;
  });

  it("parses a valid structured provider response", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      output_text: JSON.stringify({
        title: "A useful post",
        caption: "A brand-safe caption.",
        hashtags: ["#BrandMind"],
        rationale: "Grounded in approved source material.",
      }),
    }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const result = await new GeminiProvider("test-key", "test-model").generateContent(
      { sourceContent: "Source text", platform: "linkedin" },
      {
        brand: {
          id: "b", name: "Brand", websiteUrl: null, mission: "Mission", vision: null,
          audience: "Audience", positioning: null, toneOfVoice: "Clear", values: [],
          contentPillars: [], preferredVocabulary: [], prohibitedVocabulary: [],
        },
        identity: null,
        knowledge: [],
        recentFeedback: [{ text: "Use a direct opening.", platform: "linkedin", objective: "educate", format: "post", createdAt: "2026-10-13T00:00:00Z" }],
      },
    );

    expect(String(fetchMock.mock.calls[0][1]?.body)).toContain("Use a direct opening.");
    expect(result.title).toBe("A useful post");
    expect(result.hashtags).toEqual(["#BrandMind"]);
    expect(fetchMock).toHaveBeenCalledOnce();
    vi.unstubAllGlobals();
  });
});
