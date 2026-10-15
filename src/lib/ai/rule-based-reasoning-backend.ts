import type {
  IntelligenceAssessment,
  IntelligenceContext,
  ReasoningBackend,
} from "@/lib/ai/decision-loop";

/**
 * Deterministic, provider-free assessment. This is deliberately transparent and
 * conservative: it uses explicit heuristics, not a claim of language-model reasoning.
 */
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
    const vaguePatterns = [
      /^help me\.?$/i,
      /^help my brand\.?$/i,
      /^improve it\.?$/i,
      /^grow my business\.?$/i,
      /^make it better\.?$/i,
    ];
    const ambiguous = goal.length < 12 || vaguePatterns.some((pattern) => pattern.test(goal));
    const researchSignals = /\b(current|latest|today|market|competitor|competitors|industry|audience|customer|customers|pricing|price|trend|trends|benchmark|research|evidence|compare|202[5-9])\b/i.test(goal);
    const actionSignals = /\b(create|draft|write|plan|schedule|publish|generate|design|outline|organize|track|improve|grow|attract|increase|launch|sell|sales|client|clients|research|analyze|analyse|assess|evaluate|identify|understand)\b/i.test(goal);
    const previousResearch = context.previousAssessments.some((assessment) =>
      assessment.nextAction === "research" && assessment.researchRequired);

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
    if (researchSignals) {
      missingKnowledge.push({
        question: "What current external evidence supports the key assumptions?",
        whyItMatters: "Market, audience, competitor, and pricing claims can change over time.",
        decisionImpact: "Verified evidence can change prioritization and reduce unsupported assumptions.",
      });
    }

    const requiresResearch = researchSignals && !previousResearch;
    const constraintsNote = hasConstraints
      ? " A zero-spend constraint was detected; recommendations should not require paid tools, ads, or subscriptions."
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
      currentUnderstanding: currentUnderstanding + constraintsNote,
      missingKnowledge,
      researchRequired: requiresResearch,
      researchRationale: requiresResearch
        ? "The request contains market, audience, pricing, trend, or evidence signals. Verify relevant facts before treating recommendations as established."
        : "No additional live research is triggered by the current rules. This does not mean all assumptions have been verified.",
      researchQueries: requiresResearch ? [
        `${goal.slice(0, 150)} current evidence`,
        `${goal.slice(0, 150)} market or audience data`,
      ] : [],
      clarificationQuestions: [],
      nextAction: requiresResearch ? "research" : actionSignals ? "act" : "clarify",
      confidence: requiresResearch ? 0.48 : actionSignals ? 0.52 : 0.4,
    };
  }
}
