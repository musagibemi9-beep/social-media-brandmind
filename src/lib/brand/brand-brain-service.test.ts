import { describe, expect, it } from "vitest";
import { calculateBrandBrainCompleteness } from "./brand-brain-service";

describe("calculateBrandBrainCompleteness", () => {
  it("reports zero when profile and identity are empty", () => {
    const result = calculateBrandBrainCompleteness(
      {
        mission: null,
        vision: null,
        audience: null,
        positioning: null,
        tone_of_voice: null,
        values: [],
        content_pillars: [],
        preferred_vocabulary: [],
        prohibited_vocabulary: [],
      },
      null,
    );

    expect(result).toEqual({ profile: 0, identity: 0, overall: 0 });
  });

  it("calculates profile and identity completion independently", () => {
    const result = calculateBrandBrainCompleteness(
      {
        mission: "Mission",
        vision: null,
        audience: null,
        positioning: null,
        tone_of_voice: null,
        values: ["Value"],
        content_pillars: [],
        preferred_vocabulary: [],
        prohibited_vocabulary: [],
      },
      {
        logo_url: "logo",
        primary_color: "#000000",
        secondary_color: null,
        accent_color: null,
        background_color: null,
        text_color: null,
        heading_font: null,
        body_font: null,
        visual_style: null,
        imagery_rules: null,
        logo_rules: null,
      },
    );

    expect(result.profile).toBe(22);
    expect(result.identity).toBe(18);
    expect(result.overall).toBe(20);
  });
});
