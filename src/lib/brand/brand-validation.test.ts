import { describe, expect, it } from "vitest";
import { validateBrandForm } from "@/lib/brand/brand-validation";

const base = {
  name: "Maple Microdevelopment",
  websiteUrl: "https://example.org",
  mission: "Support community-led micro-development.",
  vision: "",
  audience: "Community entrepreneurs",
  positioning: "",
  toneOfVoice: "Respectful",
  values: "Community, Heritage, Resilience",
  contentPillars: "Culture, Enterprise",
};

describe("validateBrandForm", () => {
  it("normalizes the first brand profile", () => {
    expect(validateBrandForm(base)).toMatchObject({
      name: "Maple Microdevelopment",
      values: ["Community", "Heritage", "Resilience"],
      contentPillars: ["Culture", "Enterprise"],
      vision: null,
    });
  });

  it("rejects a missing brand name", () => {
    expect(() => validateBrandForm({ ...base, name: " " })).toThrow(
      "Brand name is required.",
    );
  });

  it("rejects an invalid website URL", () => {
    expect(() => validateBrandForm({ ...base, websiteUrl: "not-a-url" })).toThrow(
      "Website URL must be a valid URL.",
    );
  });
});
