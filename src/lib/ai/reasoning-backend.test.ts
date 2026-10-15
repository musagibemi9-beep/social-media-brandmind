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
    vi.stubEnv("BRANDMIND_ENABLE_FREE_HOSTED_REASONING", "true");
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
    expect(result.reasoningMethod).toBe("hosted_free_model");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe("https://api.groq.com/openai/v1/chat/completions");
  });

  it("falls back to the next configured provider when one fails", async () => {
    vi.stubEnv("GROQ_API_KEY", "test-groq-key");
    vi.stubEnv("BRANDMIND_ENABLE_FREE_HOSTED_REASONING", "true");
    vi.stubEnv("CEREBRAS_API_KEY", "test-cerebras-key");
    vi.stubEnv("BRANDMIND_REASONING_PROVIDER_ORDER", "groq,cerebras");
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
    expect(result.reasoningMethod).toBe("hosted_free_model");
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[1][0]).toBe("https://api.cerebras.ai/v1/chat/completions");
  });

  it("does not call any hosted provider by default, even when keys exist", async () => {\n    vi.stubEnv("GROQ_API_KEY", "test-groq-key");\n    vi.stubEnv("OPENAI_API_KEY", "test-openai-key");\n    const fetchMock = vi.fn();\n    vi.stubGlobal("fetch", fetchMock);\n\n    const result = await new CompatibleApiReasoningBackend().assess({\n      userRequest: "Create a 30-day plan to grow Photex Media clients without spending a penny",\n      knownContext: {},\n      evidence: [],\n      previousAssessments: [],\n    });\n\n    expect(result.reasoningMethod).toBe("built_in_rules");\n    expect(result.currentUnderstanding).toContain("zero-spend constraint");\n    expect(fetchMock).not.toHaveBeenCalled();\n  });\n\n  it("uses built-in rules and never calls paid providers when free providers are absent", async () => {
    vi.stubEnv("GROQ_API_KEY", "");
    vi.stubEnv("CEREBRAS_API_KEY", "");
    vi.stubEnv("OPENROUTER_API_KEY", "test-router-key");
    vi.stubEnv("OPENAI_API_KEY", "test-openai-key");
    vi.stubEnv("BRANDMIND_ALLOW_PAID_REASONING_FALLBACK", "true");
    vi.stubEnv("BRANDMIND_ENABLE_FREE_HOSTED_REASONING", "true");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const result = await new CompatibleApiReasoningBackend().assess({
      userRequest: "Create a 30-day plan to grow Photex Media clients with zero budget and free tools",
      knownContext: {},
      evidence: [],
      previousAssessments: [],
    });

    expect(result.reasoningMethod).toBe("built_in_rules");
    expect(result.currentUnderstanding).toContain("zero-spend constraint");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("falls back to built-in rules when a free provider returns an HTTP error", async () => {
    vi.stubEnv("GROQ_API_KEY", "test-groq-key");
    vi.stubEnv("BRANDMIND_ENABLE_FREE_HOSTED_REASONING", "true");
    vi.stubEnv("BRANDMIND_REASONING_PROVIDER_ORDER", "groq");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("model not found", { status: 404 })));

    const result = await new CompatibleApiReasoningBackend().assess({
      userRequest: "Create a 30-day plan to grow Photex Media clients with zero budget",
      knownContext: {},
      evidence: [],
      previousAssessments: [],
    });

    expect(result.reasoningMethod).toBe("built_in_rules");
    expect(result.currentUnderstanding).toContain("deterministic rules");
  });
});
