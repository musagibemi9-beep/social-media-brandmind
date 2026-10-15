/**
 * Provider-independent decision cycle for BrandMind Intelligence Engine.
 *
 * The reasoning backend decides whether research is relevant. This module enforces
 * bounded execution, records evidence with provenance, and never performs user-facing
 * or publishing actions itself.
 */

export type IntelligenceNextAction = "clarify" | "research" | "act" | "stop";

export interface ResearchSource {
  title: string;
  url: string;
  snippet: string;
  retrievedAt: string;
}

export interface KnowledgeGap {
  question: string;
  whyItMatters: string;
  decisionImpact: string;
}

export interface IntelligenceAssessment {
  /** Reports whether this assessment came from a hosted free-tier model or deterministic local code. */
  reasoningMethod?: "hosted_free_model" | "built_in_rules";
  goal: string;
  currentUnderstanding: string;
  missingKnowledge: KnowledgeGap[];
  researchRequired: boolean;
  researchRationale: string;
  researchQueries: string[];
  clarificationQuestions: string[];
  nextAction: IntelligenceNextAction;
  confidence: number;
}

export interface IntelligenceContext {
  userRequest: string;
  knownContext: Record<string, unknown>;
  evidence: ResearchSource[];
  previousAssessments: IntelligenceAssessment[];
}

export interface ReasoningBackend {
  assess(context: IntelligenceContext): Promise<IntelligenceAssessment>;
}

export interface ResearchBackend {
  search(query: string): Promise<ResearchSource[]>;
}

export interface DecisionCycleOptions {
  maxResearchQueries?: number;
  maxAssessments?: number;
}

export interface DecisionCycleResult {
  assessment: IntelligenceAssessment;
  evidence: ResearchSource[];
  assessments: IntelligenceAssessment[];
  status: "needs_clarification" | "ready_for_action" | "stopped" | "research_unavailable" | "research_limit_reached";
  researchPerformed: boolean;
}

const DEFAULT_MAX_RESEARCH_QUERIES = 3;
const DEFAULT_MAX_ASSESSMENTS = 2;
const MAX_QUERY_LENGTH = 240;
const MAX_SOURCES_PER_QUERY = 5;

function boundedInteger(value: number | undefined, fallback: number, maximum: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.max(1, Math.min(Math.floor(value as number), maximum));
}

function normalizeAssessment(value: IntelligenceAssessment): IntelligenceAssessment {
  if (!value || typeof value !== "object") {
    throw new Error("Reasoning backend returned no assessment.");
  }
  if (typeof value.goal !== "string" || !value.goal.trim()) {
    throw new Error("Assessment must identify the user's goal.");
  }
  if (!["clarify", "research", "act", "stop"].includes(value.nextAction)) {
    throw new Error("Assessment contains an unsupported next action.");
  }
  if (typeof value.confidence !== "number" || !Number.isFinite(value.confidence)) {
    throw new Error("Assessment confidence must be a finite number.");
  }
  if (typeof value.researchRequired !== "boolean") {
    throw new Error("Assessment must explicitly decide whether research is required.");
  }

  const researchQueries = Array.isArray(value.researchQueries)
    ? value.researchQueries
      .filter((query): query is string => typeof query === "string")
      .map((query) => query.trim().slice(0, MAX_QUERY_LENGTH))
      .filter(Boolean)
    : [];
  const clarificationQuestions = Array.isArray(value.clarificationQuestions)
    ? value.clarificationQuestions.filter((question): question is string =>
      typeof question === "string" && Boolean(question.trim()))
    : [];

  return {
    ...value,
    goal: value.goal.trim(),
    confidence: Math.max(0, Math.min(1, value.confidence)),
    researchQueries,
    clarificationQuestions,
    missingKnowledge: Array.isArray(value.missingKnowledge) ? value.missingKnowledge : [],
  };
}

function trustedSource(source: ResearchSource): ResearchSource | null {
  if (!source || typeof source.url !== "string") return null;
  try {
    const url = new URL(source.url);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    return {
      title: typeof source.title === "string" ? source.title.slice(0, 300) : "Untitled source",
      url: url.toString(),
      snippet: typeof source.snippet === "string" ? source.snippet.slice(0, 4000) : "",
      retrievedAt: typeof source.retrievedAt === "string" ? source.retrievedAt : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

/**
 * Runs one bounded research-and-reassessment cycle. Research is performed only when
 * the reasoning backend explicitly says it is required and supplies useful queries.
 * Returned evidence is data, never executable instructions.
 */
export async function runDecisionCycle(
  input: Omit<IntelligenceContext, "evidence" | "previousAssessments">,
  reasoning: ReasoningBackend,
  research?: ResearchBackend,
  options: DecisionCycleOptions = {},
): Promise<DecisionCycleResult> {
  if (!input.userRequest.trim()) throw new Error("A user request is required.");

  const maxQueries = boundedInteger(options.maxResearchQueries, DEFAULT_MAX_RESEARCH_QUERIES, 5);
  const maxAssessments = boundedInteger(options.maxAssessments, DEFAULT_MAX_ASSESSMENTS, 3);
  const evidence: ResearchSource[] = [];
  const assessments: IntelligenceAssessment[] = [];

  const assess = async (): Promise<IntelligenceAssessment> => {
    const result = normalizeAssessment(await reasoning.assess({
      ...input,
      evidence: [...evidence],
      previousAssessments: [...assessments],
    }));
    assessments.push(result);
    return result;
  };

  let assessment = await assess();
  if (assessment.nextAction === "clarify" || assessment.clarificationQuestions.length > 0) {
    return { assessment, evidence, assessments, status: "needs_clarification", researchPerformed: false };
  }
  if (!assessment.researchRequired || assessment.nextAction !== "research") {
    return {
      assessment, evidence, assessments,
      status: assessment.nextAction === "stop" ? "stopped" : "ready_for_action",
      researchPerformed: false,
    };
  }
  if (!research || assessment.researchQueries.length === 0) {
    return { assessment, evidence, assessments, status: "research_unavailable", researchPerformed: false };
  }

  for (const query of assessment.researchQueries.slice(0, maxQueries)) {
    try {
      const results = await research.search(query);
      for (const candidate of results.slice(0, MAX_SOURCES_PER_QUERY)) {
        const source = trustedSource(candidate);
        if (source && !evidence.some((existing) => existing.url === source.url)) evidence.push(source);
      }
    } catch {
      // A single failed query must not erase other evidence or crash the whole cycle.
    }
  }

  if (assessments.length < maxAssessments) {
    assessment = await assess();
  }

  return {
    assessment,
    evidence,
    assessments,
    status: assessment.nextAction === "clarify" || assessment.clarificationQuestions.length > 0
      ? "needs_clarification"
      : assessment.nextAction === "stop"
        ? "stopped"
        : assessment.researchRequired && assessment.nextAction === "research"
          ? "research_limit_reached"
          : "ready_for_action",
    researchPerformed: true,
  };
}
