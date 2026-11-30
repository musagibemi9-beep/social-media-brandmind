import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { evaluateStorageThresholds, type StorageAlertLevel } from "./entitlements";
import {
  classifySubscriptionAccess,
  computeEffectiveFeatureFlags,
  computeEffectiveLimit,
  DEFAULT_FREE_PLAN,
  evaluateWorkspaceStorageAllowance,
  filterActiveExtensions,
  resolveEffectivePlanKey,
  resolveWorkspacePlanLabel,
  type ExtensionGrantRecord,
  type PlanKey,
  type PlanRecord,
  type SubscriptionAccessClassification,
  type UsageMetricKey,
} from "./workspace-usage-math";

export * from "./workspace-usage-math";

export type WorkspaceUsageSummary = {
  workspaceId: string;
  planKey: PlanKey;
  planLabel: string;
  rawPlanKey: string | null;
  paymentStatus: string | null;
  accessGrantSource: string | null;
  accessClassification: SubscriptionAccessClassification;
  isPaidActive: boolean;
  degraded: boolean;
  unavailableMetrics: UsageMetricKey[];
  featureFlags: Record<string, boolean>;
  activeExtensions: ExtensionGrantRecord[];
  usage: Record<UsageMetricKey, number | null>;
  limits: Record<UsageMetricKey, number | null>;
  perBrandAccountLimit: number | null;
  storageBytes: number | null;
  storageThreshold: {
    level: StorageAlertLevel;
    usedPct: number | null;
    limitBytes: number | null;
    nonDestructiveNotice: string | null;
  };
};

export async function computeWorkspaceUsageSummary(
  db: ReturnType<typeof createAdminClient>,
  workspaceId: string,
): Promise<WorkspaceUsageSummary | null> {
  const now = new Date();
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();
  const monthEnd = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)).toISOString();
  const periodDate = monthStart.slice(0, 10);

  const [subRes, plansRes, extRes, customRes, brandsRes, membersRes, pubUsageRes, countersRes, storageRes] = await Promise.all([
    db
      .from("brandmind_workspace_subscriptions")
      .select("plan_key,account_limit,payment_status,access_grant_source,provider_subscription_id,payment_verified_at,trial_ends_at,grace_ends_at")
      .eq("workspace_id", workspaceId)
      .maybeSingle(),
    db.from("arstar_plans").select("*"),
    db
      .from("arstar_extension_grants")
      .select("id,extension_key,units,starts_at,expires_at,revoked_at,scope_type,target_brand_id,renewal_status")
      .eq("workspace_id", workspaceId)
      .order("expires_at", { ascending: true }),
    db
      .from("arstar_workspace_custom_policies")
      .select("*")
      .eq("workspace_id", workspaceId)
      .maybeSingle(),
    db.from("brands").select("id,status").eq("workspace_id", workspaceId),
    db.from("workspace_members").select("user_id", { count: "exact", head: true }).eq("workspace_id", workspaceId),
    db
      .from("arstar_publication_usage")
      .select("target_id", { count: "exact", head: true })
      .eq("workspace_id", workspaceId)
      .gte("published_at", monthStart)
      .lt("published_at", monthEnd),
    db
      .from("arstar_usage_counters")
      .select("metric,used")
      .eq("workspace_id", workspaceId)
      .eq("period_start", periodDate),
    db.rpc("arstar_workspace_storage_bytes", { p_workspace_id: workspaceId }),
  ]);

  const rawPlanKey = subRes.data?.plan_key ?? "free";
  const paymentStatus = subRes.data?.payment_status ?? "free";
  const resolved = resolveEffectivePlanKey({
    planKey: rawPlanKey,
    paymentStatus,
    trialEndsAt: subRes.data?.trial_ends_at ?? null,
    graceEndsAt: subRes.data?.grace_ends_at ?? null,
  });

  const planList = (plansRes.data ?? []) as PlanRecord[];
  const plansUnavailable = Boolean(plansRes.error) || Boolean(subRes.error);
  const customUnavailable = resolved.key === "custom" && Boolean(customRes.error);
  const extensionsUnavailable = Boolean(extRes.error);

  const rawPlan = planList.find((p) => p.key === resolved.key);
  const basePlan: PlanRecord = rawPlan
    ? {
        ...DEFAULT_FREE_PLAN,
        ...rawPlan,
        brand_limit: rawPlan.brand_limit === undefined ? DEFAULT_FREE_PLAN.brand_limit : rawPlan.brand_limit,
        account_limit: rawPlan.account_limit === undefined ? DEFAULT_FREE_PLAN.account_limit : rawPlan.account_limit,
        seat_limit: rawPlan.seat_limit === undefined ? DEFAULT_FREE_PLAN.seat_limit : rawPlan.seat_limit,
        publication_limit: rawPlan.publication_limit === undefined ? DEFAULT_FREE_PLAN.publication_limit : rawPlan.publication_limit,
        ai_action_limit: rawPlan.ai_action_limit === undefined ? DEFAULT_FREE_PLAN.ai_action_limit : rawPlan.ai_action_limit,
        storage_mb: rawPlan.storage_mb === undefined ? DEFAULT_FREE_PLAN.storage_mb : rawPlan.storage_mb,
        report_run_limit: rawPlan.report_run_limit === undefined ? DEFAULT_FREE_PLAN.report_run_limit : rawPlan.report_run_limit,
        campaign_limit: rawPlan.campaign_limit === undefined ? DEFAULT_FREE_PLAN.campaign_limit : rawPlan.campaign_limit,
        workflow_capacity: rawPlan.workflow_capacity === undefined ? DEFAULT_FREE_PLAN.workflow_capacity : rawPlan.workflow_capacity,
      }
    : DEFAULT_FREE_PLAN;
  const custom = resolved.key === "custom" && !customUnavailable ? customRes.data : null;
  const planRecord: PlanRecord = custom
    ? {
        ...basePlan,
        brand_limit: custom.brand_limit ?? basePlan.brand_limit,
        account_limit: custom.account_limit_per_brand ?? basePlan.account_limit,
        seat_limit: custom.seat_limit ?? basePlan.seat_limit,
        storage_mb: custom.storage_mb ?? basePlan.storage_mb,
        publication_limit: custom.publication_limit ?? basePlan.publication_limit,
        ai_action_limit: custom.ai_action_limit ?? basePlan.ai_action_limit,
        report_run_limit: custom.report_run_limit ?? basePlan.report_run_limit,
        campaign_limit: custom.campaign_limit ?? basePlan.campaign_limit,
        workflow_capacity: custom.workflow_capacity ?? basePlan.workflow_capacity,
        feature_flags: {
          ...(basePlan.feature_flags ?? {}),
          ...((custom.feature_flags as Record<string, boolean> | null) ?? {}),
        },
      }
    : basePlan;

  const activeExtensions = extensionsUnavailable ? [] : filterActiveExtensions(extRes.data as ExtensionGrantRecord[], now.getTime());

  const brandRows = brandsRes.data ?? [];
  const activeBrandCount = brandRows.filter((b) => b.status !== "archived").length;
  const allBrandIds = brandRows.map((b) => b.id);
  const accountsRes = allBrandIds.length && !brandsRes.error
    ? await db.from("social_accounts").select("id,metadata").in("brand_id", allBrandIds)
    : { data: [], error: brandsRes.error ?? null };

  const activeAccountCount = accountsRes.error || brandsRes.error
    ? null
    : (accountsRes.data ?? []).filter((a) => {
        const m = a.metadata && typeof a.metadata === "object" && !Array.isArray(a.metadata)
          ? (a.metadata as Record<string, unknown>)
          : null;
        return m?.brandmindArchived !== true;
      }).length;

  const counterMap = new Map<string, number>();
  for (const row of countersRes.data ?? []) {
    if (typeof row.metric === "string" && typeof row.used === "number") {
      counterMap.set(row.metric, row.used);
    }
  }

  const storageBytes = !storageRes.error && typeof storageRes.data === "number" && Number.isFinite(storageRes.data)
    ? Math.max(0, storageRes.data)
    : null;
  const storageMbUsed = storageBytes !== null ? Math.round((storageBytes / (1024 * 1024)) * 10) / 10 : null;

  const perBrandBase = resolved.key === "legacy"
    ? Math.max(subRes.data?.account_limit ?? 0, planRecord.account_limit ?? 0) || planRecord.account_limit
    : planRecord.account_limit;

  const planUnavailable = plansUnavailable || customUnavailable;
  const limitsDegraded = planUnavailable || extensionsUnavailable;
  const effectiveBrandLimit = computeEffectiveLimit(planRecord.brand_limit, "brands", activeExtensions);

  const workspacePoolBase =
    perBrandBase === null || effectiveBrandLimit === null
      ? null
      : perBrandBase * effectiveBrandLimit;

  const limits: Record<UsageMetricKey, number | null> = limitsDegraded
    ? {
        brands: null,
        accounts: null,
        seats: null,
        publications: null,
        ai_actions: null,
        storage_mb: null,
        reports: null,
        campaigns: null,
      }
    : {
        brands: effectiveBrandLimit,
        accounts: computeEffectiveLimit(workspacePoolBase, "accounts", activeExtensions),
        seats: computeEffectiveLimit(planRecord.seat_limit, "seats", activeExtensions),
        publications: computeEffectiveLimit(planRecord.publication_limit, "publications", activeExtensions),
        ai_actions: computeEffectiveLimit(planRecord.ai_action_limit, "ai_actions", activeExtensions),
        storage_mb: computeEffectiveLimit(planRecord.storage_mb, "storage_mb", activeExtensions),
        reports: computeEffectiveLimit(planRecord.report_run_limit, "reports", activeExtensions),
        campaigns: computeEffectiveLimit(planRecord.campaign_limit, "campaigns", activeExtensions),
      };

  const usage: Record<UsageMetricKey, number | null> = {
    brands: brandsRes.error ? null : activeBrandCount,
    accounts: brandsRes.error || accountsRes.error ? null : activeAccountCount,
    seats: membersRes.error ? null : membersRes.count ?? 0,
    publications: pubUsageRes.error ? null : pubUsageRes.count ?? 0,
    ai_actions: countersRes.error ? null : counterMap.get("ai_actions") ?? 0,
    storage_mb: storageMbUsed,
    reports: countersRes.error ? null : counterMap.get("reports") ?? 0,
    campaigns: countersRes.error ? null : counterMap.get("campaigns") ?? 0,
  };

  const unavailableMetrics = (Object.keys(usage) as UsageMetricKey[]).filter((k) => usage[k] === null || limitsDegraded);

  return {
    workspaceId,
    planKey: resolved.key,
    planLabel: planUnavailable
      ? "Unavailable"
      : resolveWorkspacePlanLabel({
          planKey: rawPlanKey,
          paymentStatus,
          planName: planRecord.name,
          trialEndsAt: subRes.data?.trial_ends_at ?? null,
          graceEndsAt: subRes.data?.grace_ends_at ?? null,
        }),
    rawPlanKey,
    paymentStatus,
    accessGrantSource: subRes.data?.access_grant_source ?? null,
    accessClassification: classifySubscriptionAccess({
      planKey: rawPlanKey,
      paymentStatus,
      accessGrantSource: subRes.data?.access_grant_source ?? null,
      providerSubscriptionId: subRes.data?.provider_subscription_id ?? null,
      paymentVerifiedAt: subRes.data?.payment_verified_at ?? null,
      trialEndsAt: subRes.data?.trial_ends_at ?? null,
      graceEndsAt: subRes.data?.grace_ends_at ?? null,
    }),
    isPaidActive: resolved.isPaidActive,
    degraded: limitsDegraded || extensionsUnavailable || unavailableMetrics.length > 0,
    unavailableMetrics,
    featureFlags: limitsDegraded ? {} : computeEffectiveFeatureFlags(planRecord.feature_flags, activeExtensions),
    activeExtensions,
    usage,
    limits,
    perBrandAccountLimit: limitsDegraded ? null : perBrandBase,
    storageBytes,
    storageThreshold: evaluateStorageThresholds(storageBytes, limits.storage_mb),
  };
}

export async function getWorkspaceUsageSummary(workspaceId: string): Promise<WorkspaceUsageSummary | null> {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub) return null;
  // Subscription provider references are intentionally not readable by browser roles.
  // Verify this user's workspace access before using a narrowly scoped server-side read.
  const { data: member, error: membershipError } = await supabase
    .from("workspace_members")
    .select("workspace_id")
    .eq("workspace_id", workspaceId)
    .eq("user_id", claims.claims.sub)
    .maybeSingle();
  if (membershipError || !member) return null;
  const billingAdmin = createAdminClient();
  return computeWorkspaceUsageSummary(billingAdmin, workspaceId);
}

/**
 * Operator-only usage summary loader. Call ONLY from routes already guarded by requirePlatformAdmin().
 */
export async function getAdminWorkspaceUsageSummary(
  adminDb: ReturnType<typeof createAdminClient>,
  workspaceId: string,
): Promise<WorkspaceUsageSummary | null> {
  return computeWorkspaceUsageSummary(adminDb, workspaceId);
}

export async function consumeWorkspaceAiAction(
  workspaceId: string,
  qty = 1,
): Promise<{ ok: true; used: number | null; metered: boolean } | { ok: false; reason: "limit_reached" | "unavailable"; message: string }> {
  try {
    const admin = createAdminClient();
    const { data, error } = await admin.rpc("arstar_consume", {
      p_workspace_id: workspaceId,
      p_metric: "ai_actions",
      p_qty: qty,
    });
    if (!error) {
      if (data === false) {
        return {
          ok: false,
          reason: "limit_reached",
          message: "Monthly cloud AI action allowance reached for this workspace. Use the free on-device browser writer or add AI capacity.",
        };
      }
      return { ok: true, used: typeof data === "number" ? data : null, metered: true };
    }
    if (error.code === "P0001") {
      return {
        ok: false,
        reason: "limit_reached",
        message: "Monthly cloud AI action allowance reached for this workspace. Use the free on-device browser writer or add AI capacity.",
      };
    }
    return { ok: false, reason: "unavailable", message: "Cloud AI usage metering is temporarily unavailable." };
  } catch {
    return { ok: false, reason: "unavailable", message: "Cloud AI usage metering is temporarily unavailable." };
  }
}

export class StorageQuotaError extends Error {
  status: 409 | 413 | 503;
  code: "STORAGE_LIMIT_REACHED" | "STORAGE_ACCOUNTING_UNAVAILABLE" | "MEDIA_OPERATION_CONFLICT";
  reason: "limit_reached" | "accounting_unavailable" | "media_locked";

  constructor(
    message: string,
    status: 409 | 413 | 503,
    reason: "limit_reached" | "accounting_unavailable" | "media_locked",
  ) {
    super(message);
    this.name = "StorageQuotaError";
    this.status = status;
    this.reason = reason;
    this.code =
      reason === "limit_reached"
        ? "STORAGE_LIMIT_REACHED"
        : reason === "media_locked"
          ? "MEDIA_OPERATION_CONFLICT"
          : "STORAGE_ACCOUNTING_UNAVAILABLE";
  }
}

export async function checkWorkspaceStorageAllowance(
  workspaceId: string,
  incomingBytes: number,
  options?: { excludeBytes?: number },
): Promise<{ ok: true } | { ok: false; status: 413 | 503; reason: "limit_reached" | "accounting_unavailable"; message: string }> {
  try {
    const admin = createAdminClient();
    const [limitRes, bytesRes] = await Promise.all([
      admin.rpc("arstar_plan_limit", { p_workspace_id: workspaceId, p_metric: "storage_mb" }),
      admin.rpc("arstar_workspace_storage_bytes", { p_workspace_id: workspaceId }),
    ]);

    const limitMb = !limitRes.error && typeof limitRes.data === "number" && Number.isFinite(limitRes.data)
      ? limitRes.data
      : null;
    const limitAvailable = !limitRes.error && (limitRes.data === null || limitMb !== null);

    const usedBytes = !bytesRes.error && typeof bytesRes.data === "number" && Number.isFinite(bytesRes.data) && bytesRes.data >= 0
      ? bytesRes.data
      : null;
    const usedAvailable = !bytesRes.error && usedBytes !== null;

    return evaluateWorkspaceStorageAllowance({
      limitMb,
      limitAvailable,
      usedBytes,
      usedAvailable,
      incomingBytes,
      excludeBytes: options?.excludeBytes,
    });
  } catch {
    return evaluateWorkspaceStorageAllowance({
      limitMb: null,
      limitAvailable: false,
      usedBytes: null,
      usedAvailable: false,
      incomingBytes,
      excludeBytes: options?.excludeBytes,
    });
  }
}
