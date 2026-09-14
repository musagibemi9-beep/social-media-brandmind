import { describe, expect, it } from "vitest";
import type { BrandProfile } from "./brand-profile";

describe("BrandProfile", () => {
  it("supports the core information required by Brand Brain", () => {
    const profile: BrandProfile = {
      name: "Test Brand",
      mission: "A test mission",
      vision: "A test vision",
      values: ["Integrity", "Innovation"],
      audience: "Test audience",
      positioning: "Test positioning",
      toneOfVoice: "Clear and professional",
      preferredVocabulary: ["community", "impact"],
      prohibitedVocabulary: ["example"],
      contentPillars: ["Education", "Stories"],
    };

    expect(profile.name).toBe("Test Brand");
    expect(profile.mission).toBeTruthy();
    expect(profile.values).toHaveLength(2);
    expect(profile.contentPillars).toContain("Education");
  });
});
