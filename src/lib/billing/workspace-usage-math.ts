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

const PAID_ACTIVE_STATUSES = new Set(["active"]);
const GRANTED_ACCESS_STATUSES = new Set(["admin_granted", "grandfathered"]);

export type SubscriptionAccessClassification = {
  accessSource: "verified_payment" | "admin_grant" | "trial" | "legacy_grandfather" | "free_default";
  isVerifiedPaid: boolean;
  accessActive: boolean;
  displayBadge: string;
  detailLabel: string;
};

export function classifySubscriptionAccess(input: {
  planKey?: string | null;
  paymentStatus?: string | null;
  accessGrantSource?: string | null;
  providerSubscriptionId?: string | null;
  paymentVerifiedAt?: string | null;
  trialEndsAt?: string | null;
  graceEndsAt?: string | null;
  nowMs?: number;
}): SubscriptionAccessClassification {
  const key = input.planKey ?? "free";
  const status = input.paymentStatus ?? "free";
  const now = input.nowMs ?? Date.now();
  const trialEnds = input.trialEndsAt ? Date.parse(input.trialEndsAt) : NaN;
  const graceEnds = input.graceEndsAt ? Date.parse(input.graceEndsAt) : NaN;

  if (key === "legacy" || status === "grandfathered" || input.accessGrantSource === "legacy_grandfather") {
    return {
      accessSource: "legacy_grandfather",
      isVerifiedPaid: false,
      accessActive: true,
      displayBadge: "Legacy grant (not billed)",
      detailLabel: "Grandfathered workspace capacity; no active payment subscription.",
    };
  }

  if (status === "trialing") {
    const active = Number.isNaN(trialEnds) || trialEnds > now;
    return {
      accessSource: "trial",
      isVerifiedPaid: false,
      accessActive: active,
      displayBadge: active ? "Trial access (unpaid)" : "Trial expired",
      detailLabel: active
        ? "Time-limited evaluation trial — not a paid subscription."
        : "Evaluation trial ended; workspace reverted to Free baseline.",
    };
  }

  if (status === "admin_granted" || input.accessGrantSource === "admin_grant" || input.accessGrantSource === "reseller_manual") {
    return {
      accessSource: "admin_grant",
      isVerifiedPaid: false,
      accessActive: true,
      displayBadge: "Admin grant (not paid)",
      detailLabel: "Operator-granted access for approved testing or support — no verified payment taken.",
    };
  }

  if (status === "active") {
    const hasProviderProof =
      Boolean(input.providerSubscriptionId) ||
      Boolean(input.paymentVerifiedAt) ||
      input.accessGrantSource === "verified_payment";
    if (!hasProviderProof) {
      return {
        accessSource: "admin_grant",
        isVerifiedPaid: false,
        accessActive: true,
        displayBadge: "Unverified active (treat as grant)",
        detailLabel: "No provider subscription ID recorded — treated as operator grant rather than confirmed payment.",
      };
    }
    return {
      accessSource: "verified_payment",
      isVerifiedPaid: true,
      accessActive: true,
      displayBadge: "Verified paid subscription",
      detailLabel: "Confirmed active billing provider subscription.",
    };
  }

  if (status === "past_due") {
    const inGrace = !Number.isNaN(graceEnds) && graceEnds > now;
    return {
      accessSource: "verified_payment",
      isVerifiedPaid: false,
      accessActive: inGrace,
      displayBadge: inGrace ? "Past due (grace window)" : "Past due (paused to Free)",
      detailLabel: inGrace ? "Payment past due within temporary grace period." : "Grace window expired; limits match Free baseline.",
    };
  }

  return {
    accessSource: "free_default",
    isVerifiedPaid: false,
    accessActive: key === "free",
    displayBadge: "Free / Manage baseline",
    detailLabel: "Starter workspace plan with free analytics, CRM basics, and local AI.",
  };
}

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
  const isPaidActive = PAID_ACTIVE_STATUSES.has(status);
  const active =
    isPaidActive
    || GRANTED_ACCESS_STATUSES.has(status)
    || (status === "trialing" && (Number.isNaN(trialEnds) || trialEnds > now))
    || (status === "past_due" && !Number.isNaN(graceEnds) && graceEnds > now);

  const normalizedKey: PlanKey | null =
    key === "pro" || key === "plus" || key === "custom" || key === "reseller"
      ? key
      : key === "creator"
        ? "pro"
        : key === "studio"
          ? "plus"
          : null;

  if (active && normalizedKey) {
    return isPaidActive
      ? { key: normalizedKey, isPaidActive: true }
      : { key: normalizedKey, isPaidActive: false, statusReason: status };
  }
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
