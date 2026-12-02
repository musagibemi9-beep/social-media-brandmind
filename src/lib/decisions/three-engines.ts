import { profileGoals, profileRole } from "@/lib/workspaces/experience-profile";
import { TOOL_REGISTRY, type ToolDefinition } from "@/lib/workspaces/tool-registry";

const ALWAYS_FREE_CAPABILITIES = new Set<string>([
  "analytics",
  "free_insights",
  "manual_core",
  "csv_export",
  "best_time",
  "link_in_bio",
  "brand_kit",
  "basic_brand_intelligence",
  "basic_crm",
  "basic_ai",
  "crmBasic",
  "basicAnalytics",
  "detailedSocialAnalytics",
]);

/**
 * 1. RELEVANCE ENGINE
 * Ranks tools & next actions strictly by user profile, objectives, and live workflow state.
 * Never evaluates payments, plans, or access restrictions.
 */
export type RelevanceContext = {
  role?: unknown;
  goals?: unknown;
  challenges?: string[];
  preferredWorkflows?: string[];
  hasBrand: boolean;
  connectedAccounts: number;
  draftCount: number;
  leadsCount: number;
};

export function runRelevanceEngine(ctx: RelevanceContext): Array<{ tool: ToolDefinition; relevanceScore: number; why: string }> {
  const role = profileRole(ctx.role);
  const goals = profileGoals(ctx.goals);
  const challenges = new Set(ctx.challenges ?? []);
  const workflows = new Set(ctx.preferredWorkflows ?? []);

  return TOOL_REGISTRY.map((tool) => {
    let score = 10;
    const reasons: string[] = [];

    if (role && tool.recommendedRoles?.includes(role)) {
      score += 35;
      reasons.push(`aligned to ${role} workflow`);
    }
    if (tool.recommendedGoals?.some((g) => (goals as readonly string[]).includes(g))) {
      score += 25;
      reasons.push("matches saved objective");
    }
    if (challenges.has("lead_capture") && (tool.id === "crm" || tool.id === "customer_inbox")) {
      score += 30;
      reasons.push("supports lead capture");
    }
    if (challenges.has("consistency") && (tool.id === "calendar" || tool.id === "plan_studio")) {
      score += 25;
      reasons.push("supports publishing cadence");
    }
    if (workflows.has("visual_first") && tool.id === "design_studio") {
      score += 25;
      reasons.push("matches visual-first flow");
    }
    if (!ctx.hasBrand && tool.id === "brands") {
      score += 50;
      reasons.push("first brand setup");
    }
    if (ctx.hasBrand && ctx.connectedAccounts === 0 && tool.id === "social_accounts") {
      score += 20;
      reasons.push("optional channel connection");
    }

    return {
      tool,
      relevanceScore: score,
      why: reasons[0] ?? "core workspace tool",
    };
  }).sort((a, b) => b.relevanceScore - a.relevanceScore);
}

/**
 * 2. ENTITLEMENT ENGINE
 * Determines authorization & metered capacity purely from verified workspace entitlements & usage.
 * Never looks at user preferences or guesses paid status.
 */
export type EntitlementSnapshot = {
  planKey: string;
  featureFlags: Record<string, boolean>;
  usage: Record<string, number | null>;
  limits: Record<string, number | null>;
};

export type EntitlementDecision = {
  allowed: boolean;
  reason: "free_core" | "entitled" | "quota_reached" | "upgrade_or_grant_required";
  remaining: number | null;
};

export function runEntitlementEngine(input: {
  snapshot: EntitlementSnapshot;
  feature: string;
  meterKey?: string;
}): EntitlementDecision {
  const isAlwaysFree = ALWAYS_FREE_CAPABILITIES.has(input.feature);

  if (!isAlwaysFree && input.snapshot.featureFlags[input.feature] !== true && input.snapshot.planKey !== "legacy") {
    return { allowed: false, reason: "upgrade_or_grant_required", remaining: null };
  }

  if (input.meterKey) {
    const used = input.snapshot.usage[input.meterKey] ?? null;
    const limit = input.snapshot.limits[input.meterKey] ?? null;
    if (limit !== null && used !== null) {
      const remaining = Math.max(0, limit - used);
      if (used >= limit) {
        return { allowed: false, reason: "quota_reached", remaining: 0 };
      }
      return { allowed: true, reason: isAlwaysFree ? "free_core" : "entitled", remaining };
    }
  }

  return { allowed: true, reason: isAlwaysFree ? "free_core" : "entitled", remaining: null };
}

/**
 * 3. OUTCOME ENGINE
 * Evaluates verified business results from recorded CRM leads, follow-ups, and confirmed outcomes.
 * Never fabricates conversion numbers or mixes synthetic pilot metrics with customer records.
 */
export type OutcomeRecord = {
  id: string;
  outcomeType: string | null;
  stage: string;
  isSynthetic?: boolean;
};

export type OutcomeEvaluation = {
  realLeadsCount: number;
  confirmedOutcomesCount: number;
  conversionRatePct: number | null;
  outcomeBreakdown: Record<string, number>;
  includesSyntheticData: false;
};

const CONFIRMED_OUTCOME_TYPES = new Set([
  "appointment_confirmed",
  "service_completed",
  "sale_confirmed",
]);

export function runOutcomeEngine(records: readonly OutcomeRecord[]): OutcomeEvaluation {
  // Strictly ignore synthetic demo data in customer outcome attribution.
  const real = records.filter((r) => !r.isSynthetic);
  const breakdown: Record<string, number> = {};
  let confirmed = 0;

  for (const row of real) {
    if (row.outcomeType) {
      breakdown[row.outcomeType] = (breakdown[row.outcomeType] ?? 0) + 1;
      if (CONFIRMED_OUTCOME_TYPES.has(row.outcomeType)) {
        confirmed += 1;
      }
    } else if (row.stage === "won") {
      breakdown.sale_confirmed = (breakdown.sale_confirmed ?? 0) + 1;
      confirmed += 1;
    }
  }

  return {
    realLeadsCount: real.length,
    confirmedOutcomesCount: confirmed,
    conversionRatePct: real.length > 0 ? Math.round((confirmed / real.length) * 100) : null,
    outcomeBreakdown: breakdown,
    includesSyntheticData: false,
  };
}
