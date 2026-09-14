import { describe, expect, it } from "vitest";
import { validateBrandProfileInput } from "./brand-profile-service";

describe("validateBrandProfileInput", () => {
  it("trims text and parses comma-separated lists", () => {
    const result = validateBrandProfileInput({
      mission: " Mission ",
      vision: "",
      audience: " Audience ",
      positioning: "Positioning",
      toneOfVoice: " Clear ",
      values: " Integrity, Community ",
      contentPillars: " Education, Stories ",
      preferredVocabulary: " custodians, collectives ",
      prohibitedVocabulary: " charity, helpless ",
    });

    expect(result).toEqual({
      mission: "Mission",
      vision: null,
      audience: "Audience",
      positioning: "Positioning",
      toneOfVoice: "Clear",
      values: ["Integrity", "Community"],
      contentPillars: ["Education", "Stories"],
      preferredVocabulary: ["custodians", "collectives"],
      prohibitedVocabulary: ["charity", "helpless"],
    });
  });
});
