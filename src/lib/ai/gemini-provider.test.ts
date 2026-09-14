import { describe, expect, it } from "vitest";
import { generateWithGemini } from "./gemini-provider";

describe("Gemini provider", () => {
  it("requires an API key", async () => {
    const previous = process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_API_KEY;
    await expect(generateWithGemini({ systemInstruction: "test", userPrompt: "test" })).rejects.toThrow("Gemini API key is not configured.");
    if (previous) process.env.GEMINI_API_KEY = previous;
  });
});
