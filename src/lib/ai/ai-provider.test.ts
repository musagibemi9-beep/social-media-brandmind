import { describe, expect, it, vi } from "vitest";
import { OpenAICompatibleProvider, getAiProvider } from "@/lib/ai/ai-provider";

describe("AI provider", () => {
  it("requires a server-side API key", () => {
    const original = process.env.OPENAI_API_KEY;
    delete process.env.OPENAI_API_KEY;
    expect(() => getAiProvider()).toThrow("AI is not configured");
    if (original) process.env.OPENAI_API_KEY = original;
  });

  it("parses a valid structured provider response", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      choices: [{ message: { content: JSON.stringify({
        title: "A useful post",
        caption: "A brand-safe caption.",
        hashtags: ["#BrandMind"],
        rationale: "Grounded in approved source material.",
      }) } }],
    }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const result = await new OpenAICompatibleProvider("test-key", "test-model").generateContent(
      { sourceContent: "Source text", platform: "linkedin" },
      {
        brand: {
          id: "b", name: "Brand", websiteUrl: null, mission: "Mission", vision: null,
          audience: "Audience", positioning: null, toneOfVoice: "Clear", values: [],
          contentPillars: [], preferredVocabulary: [], prohibitedVocabulary: [],
        },
        identity: null,
        knowledge: [],
      },
    );

    expect(result.title).toBe("A useful post");
    expect(result.hashtags).toEqual(["#BrandMind"]);
    expect(fetchMock).toHaveBeenCalledOnce();
    vi.unstubAllGlobals();
  });
});
