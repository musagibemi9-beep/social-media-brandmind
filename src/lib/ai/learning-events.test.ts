import { describe, expect, it } from "vitest";
import { validateLearningEventInput } from "@/lib/ai/learning-events";

describe("BrandMind learning event validation", () => {
  it("accepts a bounded feedback event and ignores unknown metadata", () => {
    expect(validateLearningEventInput({
      brandId: "brand-1",
      eventType: "feedback",
      feedbackText: "Use a clearer opening.",
      metadata: { platform: "linkedin", rating: 4, secret: "discard this" },
    })).toEqual({
      brandId: "brand-1",
      eventType: "feedback",
      contentItemId: undefined,
      feedbackText: "Use a clearer opening.",
      metadata: { platform: "linkedin", rating: 4 },
    });
  });

  it("rejects unsupported event types", () => {
    expect(() => validateLearningEventInput({
      brandId: "brand-1",
      eventType: "delete_everything",
    })).toThrow("Unsupported learning event type");
  });

  it("rejects feedback longer than 2,000 characters", () => {
    expect(() => validateLearningEventInput({
      brandId: "brand-1",
      eventType: "feedback",
      feedbackText: "x".repeat(2001),
    })).toThrow("2,000 characters or fewer");
  });

  it("rejects ratings outside the 1–5 range", () => {
    expect(() => validateLearningEventInput({
      brandId: "brand-1",
      eventType: "feedback",
      metadata: { rating: 8 },
    })).toThrow("rating must be an integer between 1 and 5");
  });
});
