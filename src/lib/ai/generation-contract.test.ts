import { describe, expect, it } from "vitest";
import {
  boundedText, classifyAiProviderFailure, validateGeneratedBrandContent,
} from "./generation-contract";

describe("AI generation response contract", () => {
  it("accepts a valid editable draft with safe defaults", () => {
    const r = validateGeneratedBrandContent({ title: "A tip", caption: "Publish only after approval." }, "draft");
    expect(r).toMatchObject({
      valid: true, generated: {
        title: "A tip", caption: "Publish only after approval.",
        ideas: [], hashtags: [], rationale: "", creativeDirections: [], suggestedPlatforms: [],
      },
    });
  });
  it("rejects unrelated or empty responses", () => {
    expect(validateGeneratedBrandContent(null, "draft").valid).toBe(false);
    expect(validateGeneratedBrandContent(["caption"], "draft").valid).toBe(false);
    expect(validateGeneratedBrandContent({ title: "No caption" }, "draft").valid).toBe(false);
  });
  it("requires ideas for ideation and campaign tasks", () => {
    expect(validateGeneratedBrandContent({ caption: "Only a caption" }, "campaign").valid).toBe(false);
    expect(validateGeneratedBrandContent({ ideas: ["Launch", "Explain"] }, "campaign").valid).toBe(true);
    expect(validateGeneratedBrandContent({ creativeDirections: ["Three-part series"] }, "ideas").valid).toBe(true);
  });
  it("bounds generated output and drops malformed fields", () => {
    const r = validateGeneratedBrandContent({
      title: "x".repeat(800),
      caption: "Text",
      ideas: ["a", 42, "b".repeat(1500)],
      hashtags: Array(50).fill("tag"),
      rationale: { dangerous: true },
    }, "draft");
    expect(r.valid).toBe(true);
    if (!r.valid) return;
    expect(r.generated.title).toHaveLength(220);
    expect(r.generated.ideas).toHaveLength(2);
    expect(r.generated.ideas[1]).toHaveLength(1000);
    expect(r.generated.hashtags).toHaveLength(30);
    expect(r.generated.rationale).toBe("");
  });
  it("bounds untrusted input text by type", () => {
    expect(boundedText("  long text  ", 4)).toBe("long");
    expect(boundedText({ value: "hidden" }, 100, "safe")).toBe("safe");
  });
  it("maps provider errors to actionable, non-secret client messages", () => {
    expect(classifyAiProviderFailure(429)).toMatchObject({ status: 429, code: "AI_RATE_LIMITED" });
    expect(classifyAiProviderFailure(401)).toMatchObject({ status: 503, code: "AI_PROVIDER_AUTH" });
    expect(classifyAiProviderFailure(500)).toMatchObject({ status: 502, code: "AI_PROVIDER_ERROR" });
  });
});
