import { describe, expect, it, vi } from "vitest";
import { runDecisionCycle, type IntelligenceAssessment, type ReasoningBackend } from "./decision-loop";

function assessment(overrides: Partial<IntelligenceAssessment> = {}): IntelligenceAssessment {
  return {
    goal: "Choose a useful brand-growth strategy",
    currentUnderstanding: "The audience and recent results are not yet known.",
    missingKnowledge: [{ question: "Who is the audience?", whyItMatters: "Strategy depends on audience.", decisionImpact: "Changes channel and content choices." }],
    researchRequired: true,
    researchRationale: "The missing evidence could materially change the recommendation.",
    researchQueries: ["audience research for this industry"],
    clarificationQuestions: [],
    nextAction: "research",
    confidence: 0.55,
    ...overrides,
  };
}

describe("BrandMind intelligence decision cycle", () => {
  it("researches only when the reasoning backend explicitly requests it, then reassesses", async () => {
    const backend: ReasoningBackend = {
      assess: vi.fn()
        .mockResolvedValueOnce(assessment())
        .mockResolvedValueOnce(assessment({ researchRequired: false, nextAction: "act", researchQueries: [] })),
    };
    const search = vi.fn().mockResolvedValue([{
      title: "Audience report",
      url: "https://example.com/report",
      snippet: "Public research result",
      retrievedAt: "2026-10-14T00:00:00Z",
    }]);

    const result = await runDecisionCycle({ userRequest: "Grow my brand", knownContext: {} }, backend, { search });

    expect(search).toHaveBeenCalledWith("audience research for this industry");
    expect(backend.assess).toHaveBeenCalledTimes(2);
    expect(result.status).toBe("ready_for_action");
    expect(result.evidence).toHaveLength(1);
    expect(result.researchPerformed).toBe(true);
  });

  it("asks for clarification rather than researching when the goal is ambiguous", async () => {
    const backend: ReasoningBackend = {
      assess: vi.fn().mockResolvedValue(assessment({
        nextAction: "clarify",
        researchRequired: false,
        clarificationQuestions: ["Which outcome matters most?"],
        researchQueries: [],
      })),
    };
    const search = vi.fn();

    const result = await runDecisionCycle({ userRequest: "Help my brand", knownContext: {} }, backend, { search });

    expect(result.status).toBe("needs_clarification");
    expect(search).not.toHaveBeenCalled();
  });

  it("rejects unsafe source schemes and bounds research query count", async () => {
    const backend: ReasoningBackend = {
      assess: vi.fn()
        .mockResolvedValueOnce(assessment({ researchQueries: ["one", "two", "three", "four"] }))
        .mockResolvedValueOnce(assessment({ researchRequired: false, nextAction: "act" })),
    };
    const search = vi.fn().mockImplementation(async (query: string) => [{
      title: query,
      url: "javascript:alert(1)",
      snippet: "not trusted",
      retrievedAt: "2026-10-14T00:00:00Z",
    }]);

    const result = await runDecisionCycle(
      { userRequest: "Research this", knownContext: {} },
      backend,
      { search },
      { maxResearchQueries: 2 },
    );

    expect(search).toHaveBeenCalledTimes(2);
    expect(result.evidence).toHaveLength(0);
    expect(result.researchPerformed).toBe(true);
  });

  it("does not claim readiness when reassessment still requires more research", async () => {
    const backend: ReasoningBackend = {
      assess: vi.fn()
        .mockResolvedValueOnce(assessment())
        .mockResolvedValueOnce(assessment({ researchRequired: true, nextAction: "research", researchQueries: ["another question"] })),
    };
    const search = vi.fn().mockResolvedValue([]);

    const result = await runDecisionCycle({ userRequest: "Research this", knownContext: {} }, backend, { search });

    expect(result.status).toBe("research_limit_reached");
    expect(result.assessment.nextAction).toBe("research");
  });

  it("does not pretend research happened when no research backend exists", async () => {
    const backend: ReasoningBackend = { assess: vi.fn().mockResolvedValue(assessment()) };
    const result = await runDecisionCycle({ userRequest: "Research this", knownContext: {} }, backend);

    expect(result.status).toBe("research_unavailable");
    expect(result.researchPerformed).toBe(false);
  });
});
