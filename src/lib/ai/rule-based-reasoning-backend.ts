import type {
  IntelligenceAssessment,
  IntelligenceContext,
  ReasoningBackend,
} from "@/lib/ai/decision-loop";

/**
 * Deterministic, provider-free assessment. It uses explicit heuristics rather
 * than pretending to provide general language-model reasoning.
 */
const STOP_WORDS = new Set([
  "a", "an", "and", "are", "as", "at", "be", "by", "for", "from", "get",
  "how", "i", "in", "into", "is", "it", "me", "my", "of", "on", "or",
  "our", "please", "the", "this", "to", "we", "what", "with", "you", "your",
  "find", "current", "latest", "research", "services",
]);

function meaningfulTerms(value: string): string[] {
  return [...new Set(value.toLowerCase().match(/[a-z0-9]+/g) ?? [])]
    .filter((term) => term.length > 2 && !STOP_WORDS.has(term));
}

function isSameResearchTopic(goal: string, previousGoal: string): boolean {
  const currentTerms = meaningfulTerms(goal);
  const previousTerms = meaningfulTerms(previousGoal);
  if (!currentTerms.length || !previousTerms.length) return goal.toLowerCase() === previousGoal.toLowerCase();
  const previousSet = new Set(previousTerms);
  const overlap = currentTerms.filter((term) => previousSet.has(term)).length;
  return overlap / Math.min(currentTerms.length, previousTerms.length) >= 0.5;
}

function buildResearchQueries(goal: string): string[] {
  const lower = goal.toLowerCase();
  const terms = meaningfulTerms(goal);
  const locationMatch = goal.match(/\b(?:in|near|around|within)\s+([A-Z][\w-]*(?:\s+[A-Z][\w-]*){0,3}(?:,\s*[A-Z][\w-]*)?)/);
  const location = locationMatch?.[1]?.trim() ?? "";
  const locationSuffix = location ? ` ${location}` : "";
  const photography = /photograph|photographer|photo studio|videograph|videographer/.test(lower);
  const priceIntent = /price|pricing|cost|rate|charge|package|afford/.test(lower);
  const competitorIntent = /competitor|competition|alternative|market share/.test(lower);
  const audienceIntent = /audience|customer demand|customer needs|buyer|client demand/.test(lower);
  const queries: string[] = [];

  if (priceIntent) {
    queries.push(photography
      ? `photography service price list packages rates${locationSuffix}`
      : `${terms.slice(0, 5).join(" ")} current prices rates cost${locationSuffix}`);
  }
  if (competitorIntent || priceIntent || photography) {
    queries.push(photography
      ? `photographers photography studios competitors services${locationSuffix}`
      : `${terms.slice(0, 5).join(" ")} competitors providers alternatives${locationSuffix}`);
  }
  if (audienceIntent || (!priceIntent && !competitorIntent) || photography) {
    queries.push(photography
      ? `photography customers demand event portrait wedding commercial${locationSuffix}`
      : `${terms.slice(0, 5).join(" ")} customer demand audience evidence${locationSuffix}`);
  }

  // Keep query angles distinct and bounded; never send the original instruction twice
  // with only a generic suffix changed.
  return [...new Set(queries.map((query) => query.trim()).filter(Boolean))].slice(0, 3);
}

export class RuleBasedReasoningBackend implements ReasoningBackend {
  async assess(context: IntelligenceContext): Promise<IntelligenceAssessment> {
    const goal = context.userRequest.trim();
    const known = context.knownContext ?? {};
    const brand = known.brand && typeof known.brand === "object"
      ? known.brand as Record<string, unknown>
      : {};
    const brandName = typeof brand.name === "string" ? brand.name : "the selected brand";
    const hasBrandContext = Object.keys(brand).length > 0;
    const hasConstraints = /\b(no budget|zero budget|zero spend|ugx\s*0|no money|free tools|without spending|don't spend|do not spend|not spending a penny|not spend a penny|spend nothing|without spending a penny|no spending)\b/i.test(goal);
    const noAudience = /\b(no existing audience|no audience|zero audience|without an audience)\b/i.test(goal);
    const noOutreach = /\b(no outreach|without outreach|not outreach|no direct outreach)\b/i.test(goal);
    const vaguePatterns = [
      /^help me\.?$/i,
      /^help my brand\.?$/i,
      /^improve it\.?$/i,
      /^grow my business\.?$/i,
      /^make it better\.?$/i,
    ];
    const ambiguous = goal.length < 12 || vaguePatterns.some((pattern) => pattern.test(goal));
    const researchSignals = /\b(current|latest|today|market|competitor|competitors|industry|audience|customer|customers|pricing|price|trend|trends|benchmark|research|evidence|compare|202[5-9])\b/i.test(goal);
    const actionSignals = /\b(create|draft|write|plan|schedule|publish|generate|design|outline|organize|track|improve|grow|attract|increase|launch|sell|sales|client|clients|customer|customers|research|analyze|analyse|assess|evaluate|identify|understand)\b/i.test(goal);
    const ambitiousTarget = /\b\d[\d,]*\s+(?:new\s+)?(?:customers|clients|sales|signups|users)\b/i.test(goal);
    const shortDeadline = /\b(?:in|within|over|for)\s+(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty)\s+(?:days?|weeks?)\b/i.test(goal);
    const feasibilityConflict = ambitiousTarget && shortDeadline && hasConstraints && noAudience && noOutreach;
    const previousResearchForSameTopic = context.previousAssessments.some((assessment) =>
      assessment.nextAction === "research"
      && assessment.researchRequired
      && isSameResearchTopic(goal, assessment.goal));

    if (ambiguous) {
      return {
        reasoningMethod: "built_in_rules",
        goal,
        currentUnderstanding: "The request is too broad for a reliable decision using deterministic rules alone.",
        missingKnowledge: [{
          question: "What specific outcome should be achieved, and by when?",
          whyItMatters: "The system cannot select a useful plan until the desired outcome is clear.",
          decisionImpact: "The target outcome determines the actions, evidence, and success measures.",
        }],
        researchRequired: false,
        researchRationale: "Clarify the desired outcome before spending effort on research.",
        researchQueries: [],
        clarificationQuestions: ["What specific result do you want, and what constraints must the plan respect?"],
        nextAction: "clarify",
        confidence: 0.62,
      };
    }

    const missingKnowledge = [];
    if (!hasBrandContext) {
      missingKnowledge.push({
        question: "What brand, product, service, or project is this goal for?",
        whyItMatters: "Brand-specific context prevents generic recommendations.",
        decisionImpact: "The target brand and its current assets may change the plan.",
      });
    }
    if (!hasConstraints) {
      missingKnowledge.push({
        question: "What budget, time, tools, and other constraints apply?",
        whyItMatters: "Recommendations must be feasible with the resources actually available.",
        decisionImpact: "Constraints determine which actions are practical and affordable.",
      });
    }
    if (researchSignals && !feasibilityConflict) {
      missingKnowledge.push({
        question: "What current external evidence supports the key assumptions?",
        whyItMatters: "Market, audience, pricing, and competitor claims can change over time.",
        decisionImpact: "Verified evidence can change prioritization and reduce unsupported assumptions.",
      });
    }
    if (feasibilityConflict) {
      missingKnowledge.push({
        question: "Which constraint can change: target size, deadline, or access to an audience and outreach?",
        whyItMatters: "The stated target depends on reaching people, but the request rules out the usual acquisition channels.",
        decisionImpact: "A feasible plan needs at least one adjustable constraint or a smaller validated target.",
      });
    }

    const requiresResearch = researchSignals && !previousResearchForSameTopic && !feasibilityConflict;
    const constraintsNote = hasConstraints
      ? " A zero-spend constraint was detected; recommendations should not require paid tools, ads, or subscriptions."
      : "";
    const feasibilityNote = feasibilityConflict
      ? " The target and deadline conflict with the stated lack of budget, audience, and outreach. Treat the target as unvalidated; do not promise that it is achievable."
      : "";
    const currentUnderstanding = [
      hasBrandContext ? `Brand context is available for ${brandName}.` : "Brand-specific context is incomplete.",
      hasConstraints ? "The request explicitly signals a no-spend constraint." : "The request does not clearly specify a budget constraint.",
      researchSignals ? "The request includes topics where current evidence may affect the decision." : "No strong current-evidence trigger was detected by the built-in rules.",
      context.evidence.length > 0 ? `${context.evidence.length} retrieved source(s) were supplied for consideration; the rules do not independently verify their factual accuracy.` : "No retrieved sources were supplied to this assessment.",
      "This assessment was produced by deterministic rules, not a language model.",
    ].join(" ");

    return {
      reasoningMethod: "built_in_rules",
      goal,
      currentUnderstanding: currentUnderstanding + constraintsNote + feasibilityNote,
      missingKnowledge,
      researchRequired: requiresResearch,
      researchRationale: feasibilityConflict
        ? "Resolve the conflict between the target and constraints before spending effort on market research."
        : requiresResearch
          ? "The request contains market, audience, pricing, trend, or competitor signals. Verify relevant facts before treating recommendations as established."
          : "No additional live research is triggered by the current rules. This does not mean all assumptions have been verified.",
      researchQueries: requiresResearch ? buildResearchQueries(goal) : [],
      clarificationQuestions: feasibilityConflict
        ? ["Would you prefer to reduce the target, extend the deadline, or allow some form of free outreach?"]
        : [],
      nextAction: feasibilityConflict
        ? "clarify"
        : requiresResearch
          ? "research"
          : actionSignals ? "act" : "clarify",
      confidence: feasibilityConflict ? 0.55 : requiresResearch ? 0.48 : actionSignals ? 0.52 : 0.4,
    };
  }
}
