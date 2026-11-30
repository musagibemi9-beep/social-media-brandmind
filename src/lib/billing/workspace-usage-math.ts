export type PlanKey = "free" | "pro" | "plus" | "custom" | "reseller" | "legacy";

export type PlanRecord = {
  key: PlanKey;
  name: string;
  tagline: string | null;
  monthly_usd_cents: number | null;
  yearly_usd_cents: number | null;
  brand_limit: number | null;
  account_limit: number | null;
  seat_limit: number | null;
  publication_limit: number | null;
  ai_action_limit: number | null;
  storage_mb: number | null;
  report_run_limit: number | null;
  campaign_limit: number | null;
  workflow_capacity: number | null;
  feature_flags: Record<string, boolean> | null;
};

export type ExtensionGrantRecord = {
  id: string;
  extension_key: string;
  units: number;
  starts_at: string;
  expires_at: string;
  revoked_at: string | null;
  scope_type?: "workspace" | "brand" | "shared_capacity" | null;
  target_brand_id?: string | null;
  renewal_status?: string | null;
};

export type UsageMetricKey =
  | "brands"
  | "accounts"
  | "seats"
  | "publications"
  | "ai_actions"
  | "storage_mb"
  | "reports"
  | "campaigns";

const ACTIVE_PAYMENT_STATUSES = new Set(["active", "grandfathered"]);

export const DEFAULT_FREE_PLAN: PlanRecord = {
  key: "free",
  name: "Free / Manage",
  tagline: "Run one brand cleanly with manual publishing, free analytics, CRM basics & local AI.",
  monthly_usd_cents: 0,
  yearly_usd_cents: 0,
  brand_limit: 1,
  account_limit: 4,
  seat_limit: 1,
  publication_limit: 60,
  ai_action_limit: 50,
  storage_mb: 100,
  report_run_limit: 5,
  campaign_limit: 0,
  workflow_capacity: 0,
  feature_flags: {
    free_insights: true,
    manual_core: true,
    csv_export: true,
    best_time: true,
    link_in_bio: true,
    brand_kit: true,
    basic_brand_intelligence: true,
    basic_crm: true,
    basic_ai: true,
    brand_brain: false,
    advanced_brand: false,
    campaigns: false,
    recurring_workflows: false,
    mcp_access: false,
    approvals: false,
    bulk_design: false,
    multi_brand_campaigns: false,
    crm_automation: false,
    white_label: false,
  },
};

export function resolveEffectivePlanKey(input: {
  planKey?: string | null;
  paymentStatus?: string | null;
  trialEndsAt?: string | null;
  graceEndsAt?: string | null;
  nowMs?: number;
}): { key: PlanKey; isPaidActive: boolean; statusReason?: string } {
  const key = input.planKey ?? "free";
  const status = input.paymentStatus ?? "not_configured";
  const now = input.nowMs ?? Date.now();
  if (key === "legacy") return { key: "legacy", isPaidActive: false };

  const trialEnds = input.trialEndsAt ? Date.parse(input.trialEndsAt) : NaN;
  const graceEnds = input.graceEndsAt ? Date.parse(input.graceEndsAt) : NaN;
  const active =
    ACTIVE_PAYMENT_STATUSES.has(status)
    || (status === "trialing" && (Number.isNaN(trialEnds) || trialEnds > now))
    || (status === "past_due" && !Number.isNaN(graceEnds) && graceEnds > now);

  if (active && (key === "pro" || key === "plus" || key === "custom" || key === "reseller")) {
    return { key, isPaidActive: true };
  }
  if (active && key === "creator") return { key: "pro", isPaidActive: true };
  if (active && key === "studio") return { key: "plus", isPaidActive: true };
  return { key: "free", isPaidActive: false };
}

export function resolveWorkspacePlanLabel(input: {
  planKey?: string | null;
  paymentStatus?: string | null;
  planName?: string | null;
  trialEndsAt?: string | null;
  graceEndsAt?: string | null;
}): string {
  const resolved = resolveEffectivePlanKey(input);
  if (input.planName && resolved.key !== "free") return input.planName;
  switch (resolved.key) {
    case "free":
      return "Free / Manage";
    case "pro":
      return "Pro / Grow";
    case "plus":
      return "Plus / Scale";
    case "custom":
      return "Custom / Convert";
    case "reseller":
      return "Reseller / White-label";
    case "legacy":
      return "Existing access (Legacy)";
  }
}

export function filterActiveExtensions(
  grants: readonly ExtensionGrantRecord[] | null | undefined,
  nowMs = Date.now(),
): ExtensionGrantRecord[] {
  return (grants ?? []).filter((g) => {
    if (g.revoked_at) return false;
    const starts = Date.parse(g.starts_at);
    const ends = Date.parse(g.expires_at);
    return Number.isFinite(starts) && Number.isFinite(ends) && starts <= nowMs && ends > nowMs;
  });
}

const METRIC_TO_EXTENSION_KEY: Partial<Record<UsageMetricKey, string>> = {
  brands: "brands",
  accounts: "socialAccounts",
  seats: "teamMembers",
  publications: "publications",
  ai_actions: "aiActions",
  storage_mb: "storageMB",
};

export function computeEffectiveLimit(
  baseLimit: number | null | undefined,
  metric: UsageMetricKey,
  activeExtensions: readonly ExtensionGrantRecord[],
): number | null {
  if (baseLimit === null || baseLimit === undefined) return null;
  const extKey = METRIC_TO_EXTENSION_KEY[metric];
  if (!extKey) return baseLimit;
  const extra = activeExtensions
    .filter((g) => g.extension_key === extKey && Number.isFinite(g.units) && g.units > 0)
    .reduce((sum, g) => sum + g.units, 0);
  return baseLimit + extra;
}

export function computeEffectiveFeatureFlags(
  planFlags: Record<string, boolean> | null | undefined,
  activeExtensions: readonly ExtensionGrantRecord[],
): Record<string, boolean> {
  const out: Record<string, boolean> = { ...(planFlags ?? {}) };
  const keys = new Set(activeExtensions.map((g) => g.extension_key));
  if (keys.has("advancedBrand")) {
    out.brand_brain = true;
    out.advanced_brand = true;
  }
  if (keys.has("campaigns")) out.campaigns = true;
  if (keys.has("crm")) {
    out.crm = true;
    out.crm_automation = true;
  }
  if (keys.has("teamWorkflows")) out.approvals = true;
  for (const key of keys) {
    if (!["storageMB", "brands", "socialAccounts", "publications", "teamMembers", "aiActions"].includes(key)) {
      out[key] = true;
    }
  }
  return out;
}

export function evaluateWorkspaceStorageAllowance(input: {
  limitMb: number | null;
  limitAvailable: boolean;
  usedBytes: number | null;
  usedAvailable: boolean;
  incomingBytes: number;
  excludeBytes?: number;
}): { ok: true } | { ok: false; status: 413 | 503; reason: "limit_reached" | "accounting_unavailable"; message: string } {
  if (!input.limitAvailable) {
    return {
      ok: false,
      status: 503,
      reason: "accounting_unavailable",
      message: "Workspace storage quota verification is temporarily unavailable. Upload paused safely.",
    };
  }
  if (input.limitMb === null) {
    return { ok: true };
  }
  if (!input.usedAvailable || input.usedBytes === null || !Number.isFinite(input.usedBytes) || input.usedBytes < 0) {
    return {
      ok: false,
      status: 503,
      reason: "accounting_unavailable",
      message: "Workspace storage accounting is temporarily unavailable. Upload paused to avoid exceeding quota unverified.",
    };
  }
  if (!Number.isFinite(input.incomingBytes) || input.incomingBytes < 0) {
    return {
      ok: false,
      status: 503,
      reason: "accounting_unavailable",
      message: "Invalid upload byte count.",
    };
  }
  const exclude = Number.isFinite(input.excludeBytes) && (input.excludeBytes ?? 0) > 0 ? (input.excludeBytes ?? 0) : 0;
  const effectiveUsedBytes = Math.max(0, input.usedBytes - exclude);
  const maxBytes = input.limitMb * 1024 * 1024;
  if (effectiveUsedBytes + input.incomingBytes > maxBytes) {
    return {
      ok: false,
      status: 413,
      reason: "limit_reached",
      message: `Workspace storage allowance (${input.limitMb} MB) reached. Existing media remains safe; remove unused files or add storage capacity before uploading more.`,
    };
  }
  return { ok: true };
}
