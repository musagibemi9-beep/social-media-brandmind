import { afterEach, describe, expect, it, vi } from "vitest";
import { CompatibleApiReasoningBackend } from "./reasoning-backend";

const validAssessment = {
  goal: "Understand the audience",
  currentUnderstanding: "The audience is not specified.",
  missingKnowledge: [],
  researchRequired: false,
  researchRationale: "The user can clarify the audience.",
  researchQueries: [],
  clarificationQuestions: ["Who is the intended audience?"],
  nextAction: "clarify",
  confidence: 0.6,
};

describe("CompatibleApiReasoningBackend", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("asks a reasoning provider for a structured assessment", async () => {
    vi.stubEnv("GROQ_API_KEY", "test-key");
    vi.stubEnv("BRANDMIND_REASONING_PROVIDER_ORDER", "groq");
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      choices: [{ message: { content: JSON.stringify(validAssessment) } }],
    }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const backend = new CompatibleApiReasoningBackend();
    const result = await backend.assess({
      userRequest: "Help my brand",
      knownContext: {},
      evidence: [],
      previousAssessments: [],
    });

    expect(result.nextAction).toBe("clarify");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe("https://api.groq.com/openai/v1/chat/completions");
  });

  it("falls back to the next configured provider when one fails", async () => {
    vi.stubEnv("GROQ_API_KEY", "test-groq-key");
    vi.stubEnv("OPENROUTER_API_KEY", "test-router-key");
    vi.stubEnv("BRANDMIND_ALLOW_PAID_REASONING_FALLBACK", "true");
    vi.stubEnv("BRANDMIND_REASONING_PROVIDER_ORDER", "groq,openrouter");
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response("unavailable", { status: 503 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        choices: [{ message: { content: JSON.stringify(validAssessment) } }],
      }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const result = await new CompatibleApiReasoningBackend().assess({
      userRequest: "Help my brand",
      knownContext: {},
      evidence: [],
      previousAssessments: [],
    });

    expect(result.nextAction).toBe("clarify");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("does not use paid provider keys unless paid fallback is explicitly enabled", async () => {
    vi.stubEnv("GROQ_API_KEY", "");
    vi.stubEnv("CEREBRAS_API_KEY", "");
    vi.stubEnv("OPENROUTER_API_KEY", "test-router-key");
    vi.stubEnv("OPENAI_API_KEY", "test-openai-key");
    vi.stubEnv("BRANDMIND_ALLOW_PAID_REASONING_FALLBACK", "false");
    await expect(new CompatibleApiReasoningBackend().assess({
      userRequest: "Help my brand",
      knownContext: {},
      evidence: [],
      previousAssessments: [],
    })).rejects.toThrow("No eligible reasoning provider is configured");
  });

  it("fails clearly when no provider is configured", async () => {
    vi.stubEnv("GROQ_API_KEY", "");
    vi.stubEnv("OPENROUTER_API_KEY", "");
    vi.stubEnv("CEREBRAS_API_KEY", "");
    vi.stubEnv("OPENAI_API_KEY", "");
    await expect(new CompatibleApiReasoningBackend().assess({
      userRequest: "Help my brand",
      knownContext: {},
      evidence: [],
      previousAssessments: [],
    })).rejects.toThrow("No eligible reasoning provider is configured");
  });
});
