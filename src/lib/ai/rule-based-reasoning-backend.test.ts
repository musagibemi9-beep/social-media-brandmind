import { describe, expect, it } from "vitest";
import { RuleBasedReasoningBackend } from "./rule-based-reasoning-backend";
import type { IntelligenceContext } from "./decision-loop";

function context(userRequest: string, overrides: Partial<IntelligenceContext> = {}): IntelligenceContext {
  return {
    userRequest,
    knownContext: {},
    evidence: [],
    previousAssessments: [],
    ...overrides,
  };
}

describe("RuleBasedReasoningBackend", () => {
  const backend = new RuleBasedReasoningBackend();

  it("asks for clarification on a vague goal instead of guessing", async () => {
    const result = await backend.assess(context("Help my brand"));

    expect(result.reasoningMethod).toBe("built_in_rules");
    expect(result.nextAction).toBe("clarify");
    expect(result.clarificationQuestions.length).toBeGreaterThan(0);
    expect(result.researchRequired).toBe(false);
  });

  it("detects a no-spend constraint phrased as not spending a penny", async () => {
    const result = await backend.assess(context(
      "Create a 30-day plan to grow Photex Media and attract clients without spending a penny",
    ));

    expect(result.currentUnderstanding).toContain("zero-spend constraint");
    expect(result.currentUnderstanding).toContain("not a language model");
    expect(result.nextAction).toBe("act");
  });

  it("flags changing market evidence for research without claiming research already happened", async () => {
    const result = await backend.assess(context(
      "Research current customer demand and pricing trends for photography services in Uganda",
    ));

    expect(result.nextAction).toBe("research");
    expect(result.researchRequired).toBe(true);
    expect(result.researchQueries.length).toBeGreaterThan(0);
    expect(result.currentUnderstanding).toContain("current evidence");
  });

  it("does not repeat the same research decision after a research assessment already occurred", async () => {
    const result = await backend.assess(context(
      "Research current customer demand and pricing trends for photography services",
      {
        previousAssessments: [{
          goal: "Research customer demand",
          currentUnderstanding: "Current market evidence is needed.",
          missingKnowledge: [],
          researchRequired: true,
          researchRationale: "Evidence may change the decision.",
          researchQueries: ["customer demand"],
          clarificationQuestions: [],
          nextAction: "research",
          confidence: 0.4,
        }],
      },
    ));

    expect(result.researchRequired).toBe(false);
    expect(result.researchQueries).toEqual([]);
    expect(result.nextAction).toBe("act");
  });

  it("does not claim to have live evidence or calibrated certainty", async () => {
    const result = await backend.assess(context(
      "Create a plan to attract more clients with free tools and no budget",
    ));

    expect(result.currentUnderstanding).toContain("deterministic rules");
    expect(result.researchRequired).toBe(false);
    expect(result.confidence).toBeGreaterThanOrEqual(0);
    expect(result.confidence).toBeLessThanOrEqual(1);
  });
});
