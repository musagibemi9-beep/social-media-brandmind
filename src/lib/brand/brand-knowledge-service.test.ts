import { describe, expect, it } from "vitest";
import { validateBrandKnowledgeInput } from "./brand-knowledge-service";

describe("validateBrandKnowledgeInput", () => {
  const base = {
    title: " About Maple ",
    knowledgeType: "about",
    content: "  Approved brand fact.  ",
    sourceUrl: "https://example.com/about",
    sourceType: "website" as const,
    reviewStatus: "pending" as const,
  };

  it("trims valid knowledge, preserves provenance state, and captures bounded change reasons", () => {
    expect(validateBrandKnowledgeInput({ ...base, changeReason: "  Clarified Q4 campaign claim  " })).toEqual({
      title: "About Maple",
      knowledgeType: "about",
      content: "Approved brand fact.",
      sourceUrl: "https://example.com/about",
      sourceType: "website",
      reviewStatus: "pending",
      changeReason: "Clarified Q4 campaign claim",
    });
  });

  it("rejects empty content", () => {
    expect(() => validateBrandKnowledgeInput({ ...base, content: "   " })).toThrow("Knowledge content is required.");
  });

  it("rejects an invalid source URL", () => {
    expect(() => validateBrandKnowledgeInput({ ...base, sourceUrl: "not-a-url" })).toThrow("Source URL must be a valid URL.");
  });

  it("rejects unsupported review states at runtime", () => {
    expect(() => validateBrandKnowledgeInput({ ...base, reviewStatus: "unknown" as never })).toThrow("Invalid knowledge review status.");
  });
});
