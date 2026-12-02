export type BrandMindPlanKey = "free" | "pro" | "plus" | "custom" | "legacy";

export type BrandMindPlan = {
  key: Exclude<BrandMindPlanKey, "legacy">;
  name: string;
  purpose: string;
  monthlyUSD: number | null;
  brandsLimit: number | null;
  accountLimitPerBrand: number | null;
  storageMiB: number | null;
  description: string;
  included: readonly string[];
};

export const BRANDMIND_PLANS: readonly BrandMindPlan[] = [
  {
    key: "free",
    name: "Free",
    purpose: "Manage",
    monthlyUSD: 0,
    brandsLimit: 1,
    accountLimitPerBrand: 4,
    storageMiB: 100,
    description: "Run one brand cleanly with manual publishing, free analytics, CRM basics, and browser-local AI.",
    included: [
      "1 brand · 4 social accounts per brand",
      "100 MB media storage + 4 starter cloud imports",
      "All available social analytics & CSV export free",
      "Basic CRM (enquiry, follow-up, manual outcome tracking)",
    ],
  },
  {
    key: "pro",
    name: "Pro",
    purpose: "Grow",
    monthlyUSD: 9.99,
    brandsLimit: 3,
    accountLimitPerBrand: 5,
    storageMiB: 10240,
    description: "Scale up to 3 brands with 5 social accounts per brand (15 standard max), Brand Intelligence, and campaigns.",
    included: [
      "3 brands · 5 social accounts per brand (15 standard max)",
      "10 GiB (10,240 MiB) media storage",
      "Brand Intelligence, campaigns, CRM automation & MCP access",
      "1,000 external AI actions & 300 monthly publications",
    ],
  },
  {
    key: "plus",
    name: "Plus",
    purpose: "Scale",
    monthlyUSD: 49.99,
    brandsLimit: 15,
    accountLimitPerBrand: null,
    storageMiB: 40960,
    description: "Built for multi-brand teams and agencies with cross-brand campaigns, approvals, and bulk workflows.",
    included: [
      "15 brands · unlimited social accounts per brand (subscription level)",
      "40 GiB (40,960 MiB) media storage",
      "Approvals, bulk design, cross-brand campaigns & agency workflows",
      "5,000 external AI actions & 1,500 monthly publications",
    ],
  },
  {
    key: "custom",
    name: "Custom",
    purpose: "Convert",
    monthlyUSD: null,
    brandsLimit: null,
    accountLimitPerBrand: null,
    storageMiB: null,
    description: "Explicitly configured capacities, CRM extensions, and workflow grants agreed with your organization.",
    included: [
      "Free core modules and all social analytics preserved",
      "Custom brand, social account, seat, and storage allocations",
      "Explicit feature and extension grants with full audit history",
    ],
  },
] as const;

export const DEFAULT_FREE_ACCOUNT_LIMIT = 4;

export const PROPOSED_PRICING_NOTE =
  "Introductory USD prices are proposed, not an active checkout offer. Billing remains disabled pending verified merchant setup.";

export function normalizePlanKey(key: string | null | undefined): BrandMindPlanKey | null {
  if (!key) return null;
  if (key === "creator") return "pro";
  if (key === "studio") return "plus";
  if (key === "free" || key === "pro" || key === "plus" || key === "custom" || key === "legacy") {
    return key;
  }
  return null;
}

export function visiblePlan(key: string | null | undefined): BrandMindPlan | null {
  const normalized = normalizePlanKey(key);
  if (!normalized || normalized === "legacy") return null;
  return BRANDMIND_PLANS.find((plan) => plan.key === normalized) ?? null;
}

export function connectionSlots(input: {
  planKey?: string | null;
  accountLimit?: number | null;
  used: number;
}) {
  const normalized = normalizePlanKey(input.planKey);
  const plan = visiblePlan(normalized);
  const used = Math.max(0, Math.trunc(input.used));

  // Plus has no subscription-level per-brand social account limit unless overridden explicitly.
  if (normalized === "plus" && input.accountLimit === undefined) {
    return { used, limit: null as number | null, remaining: null as number | null, limitReached: false };
  }
  if (input.accountLimit === null && (normalized === "plus" || normalized === "custom" || normalized === "legacy")) {
    return { used, limit: null as number | null, remaining: null as number | null, limitReached: false };
  }

  const limit =
    Number.isInteger(input.accountLimit) && Number(input.accountLimit) >= 1
      ? Number(input.accountLimit)
      : plan?.accountLimitPerBrand ?? DEFAULT_FREE_ACCOUNT_LIMIT;

  return {
    used,
    limit,
    remaining: Math.max(0, limit - used),
    limitReached: used >= limit,
  };
}
