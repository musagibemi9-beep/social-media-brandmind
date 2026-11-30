import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import { STORAGE_WARNING_THRESHOLDS } from "./arstarcom-offers";
import {
  DEFAULT_FREE_PLAN,
  filterActiveExtensions,
  resolveEffectivePlanKey,
  computeEffectiveLimit,
  computeEffectiveFeatureFlags,
  type ExtensionGrantRecord,
  type PlanKey,
  type PlanRecord,
} from "./workspace-usage-math";

export const ALWAYS_FREE_CAPABILITIES = new Set<string>([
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

export type StorageAlertLevel = "healthy" | "warning_80" | "critical_95" | "blocked_100" | "unlimited" | "unavailable";

export function evaluateStorageThresholds(usedBytes: number | null, limitMb: number | null): {
  level: StorageAlertLevel;
  usedPct: number | null;
  limitBytes: number | null;
  nonDestructiveNotice: string | null;
} {
  if (limitMb === null) {
    return { level: "unlimited", usedPct: null, limitBytes: null, nonDestructiveNotice: null };
  }
  if (usedBytes === null || !Number.isFinite(usedBytes) || usedBytes < 0) {
    return {
      level: "unavailable",
      usedPct: null,
      limitBytes: limitMb * 1024 * 1024,
      nonDestructiveNotice: "Storage accounting unavailable. Uploads pause safely; existing media remains untouched.",
    };
  }
  const limitBytes = Math.max(1, limitMb * 1024 * 1024);
  const usedPct = Math.round((usedBytes / limitBytes) * 100);
  if (usedPct >= STORAGE_WARNING_THRESHOLDS.blockedPct) {
    return {
      level: "blocked_100",
      usedPct,
      limitBytes,
      nonDestructiveNotice: "Storage is at or above capacity. Existing media stays intact; remove unused files or add storage before uploading new media.",
    };
  }
  if (usedPct >= STORAGE_WARNING_THRESHOLDS.criticalPct) {
    return {
      level: "critical_95",
      usedPct,
      limitBytes,
      nonDestructiveNotice: "Storage usage is at 95%+. Uploads pause cleanly at 100% without deleting any files.",
    };
  }
  if (usedPct >= STORAGE_WARNING_THRESHOLDS.warningPct) {
    return {
      level: "warning_80",
      usedPct,
      limitBytes,
      nonDestructiveNotice: "Storage usage passed 80%. Consider cleaning unused drafts or adding a storage package.",
    };
  }
  return { level: "healthy", usedPct, limitBytes, nonDestructiveNotice: null };
}

export type EntitlementCheckResult =
  | { allowed: true; planKey: PlanKey; reason: "free_core" | "plan_included" | "active_extension" | "legacy" }
  | { allowed: false; status: 403; code: "ENTITLEMENT_REQUIRED"; planKey: PlanKey; message: string };

export async function requireWorkspaceFeatureEntitlement(input: {
  workspaceId: string;
  feature: string;
  customLabel?: string;
}): Promise<EntitlementCheckResult> {
  if (ALWAYS_FREE_CAPABILITIES.has(input.feature)) {
    return { allowed: true, planKey: "free", reason: "free_core" };
  }

  try {
    const admin = createAdminClient();
    const { data: rpcAllowed, error: rpcError } = await admin.rpc("arstar_entitlement", {
      p_workspace_id: input.workspaceId,
      p_feature: input.feature,
    });

    const [subRes, plansRes, extRes, customRes] = await Promise.all([
      admin
        .from("brandmind_workspace_subscriptions")
        .select("plan_key,payment_status,trial_ends_at,grace_ends_at")
        .eq("workspace_id", input.workspaceId)
        .maybeSingle(),
      admin.from("arstar_plans").select("*"),
      admin
        .from("arstar_extension_grants")
        .select("id,extension_key,units,starts_at,expires_at,revoked_at,scope_type,target_brand_id")
        .eq("workspace_id", input.workspaceId),
      admin
        .from("arstar_workspace_custom_policies")
        .select("*")
        .eq("workspace_id", input.workspaceId)
        .maybeSingle(),
    ]);

    const resolved = resolveEffectivePlanKey({
      planKey: subRes.data?.plan_key ?? "free",
      paymentStatus: subRes.data?.payment_status ?? "free",
      trialEndsAt: subRes.data?.trial_ends_at ?? null,
      graceEndsAt: subRes.data?.grace_ends_at ?? null,
    });

    if (!rpcError && rpcAllowed === true) {
      return {
        allowed: true,
        planKey: resolved.key,
        reason: resolved.key === "legacy" ? "legacy" : "plan_included",
      };
    }

    if (!rpcError && rpcAllowed === false) {
      return {
        allowed: false,
        status: 403,
        code: "ENTITLEMENT_REQUIRED",
        planKey: resolved.key,
        message: `${input.customLabel ?? input.feature} requires an active entitlement or approved extension grant on this workspace.`,
      };
    }

    // Fallback when DB RPC signature is unavailable in isolated/local mode.
    const planRecord = ((plansRes.data ?? []) as PlanRecord[]).find((p) => p.key === resolved.key) ?? DEFAULT_FREE_PLAN;
    const mergedFlags = {
      ...(planRecord.feature_flags ?? {}),
      ...(resolved.key === "custom" && customRes.data?.feature_flags
        ? (customRes.data.feature_flags as Record<string, boolean>)
        : {}),
    };
    const activeExt = filterActiveExtensions((extRes.data ?? []) as ExtensionGrantRecord[]);
    const effectiveFlags = computeEffectiveFeatureFlags(mergedFlags, activeExt);
    if (effectiveFlags[input.feature] === true || resolved.key === "legacy") {
      return {
        allowed: true,
        planKey: resolved.key,
        reason: resolved.key === "legacy" ? "legacy" : activeExt.length ? "active_extension" : "plan_included",
      };
    }

    return {
      allowed: false,
      status: 403,
      code: "ENTITLEMENT_REQUIRED",
      planKey: resolved.key,
      message: `${input.customLabel ?? input.feature} requires an active entitlement or approved extension grant on this workspace.`,
    };
  } catch {
    return {
      allowed: false,
      status: 403,
      code: "ENTITLEMENT_REQUIRED",
      planKey: "free",
      message: `${input.customLabel ?? input.feature} could not be verified for this workspace.`,
    };
  }
}

export async function checkBrandSocialSlotCapacity(input: {
  brandId: string;
  workspaceId: string;
  incomingPlatform?: string;
  incomingProviderAccountId?: string;
}): Promise<{
  allowed: boolean;
  used: number;
  limit: number | null;
  sharedPoolAvailable: boolean;
  message?: string;
}> {
  const admin = createAdminClient();
  const [limitRes, brandAccRes] = await Promise.all([
    admin.rpc("arstar_brand_account_limit", { p_brand_id: input.brandId }),
    admin.from("social_accounts").select("id,platform,provider_account_id,metadata").eq("brand_id", input.brandId),
  ]);

  const activeBrandAccounts = (brandAccRes.data ?? []).filter((acc) => {
    const meta = acc.metadata && typeof acc.metadata === "object" && !Array.isArray(acc.metadata)
      ? (acc.metadata as Record<string, unknown>)
      : null;
    return meta?.brandmindArchived !== true;
  });

  // Reconnecting an already-linked provider account inside this brand is always non-destructive.
  if (
    input.incomingPlatform &&
    input.incomingProviderAccountId &&
    activeBrandAccounts.some(
      (a) => a.platform === input.incomingPlatform && a.provider_account_id === input.incomingProviderAccountId,
    )
  ) {
    return {
      allowed: true,
      used: activeBrandAccounts.length,
      limit: typeof limitRes.data === "number" ? limitRes.data : null,
      sharedPoolAvailable: false,
    };
  }

  const used = activeBrandAccounts.length;
  const brandLimit = limitRes.error ? 4 : (limitRes.data as number | null);

  if (brandLimit === null || used < brandLimit) {
    return { allowed: true, used, limit: brandLimit, sharedPoolAvailable: false };
  }

  // Check explicit shared-capacity extensions across the workspace.
  const { data: sharedGrants } = await admin
    .from("arstar_extension_grants")
    .select("id,extension_key,units,starts_at,expires_at,revoked_at,scope_type,target_brand_id")
    .eq("workspace_id", input.workspaceId)
    .eq("extension_key", "socialAccounts")
    .eq("scope_type", "shared_capacity");

  const activeShared = filterActiveExtensions((sharedGrants ?? []) as ExtensionGrantRecord[]);
  const sharedUnits = activeShared.reduce((s, g) => s + g.units, 0);

  if (sharedUnits > 0) {
    const { data: poolRes } = await admin.rpc("arstar_plan_limit", {
      p_workspace_id: input.workspaceId,
      p_metric: "accounts",
    });
    const { data: wsBrands } = await admin
      .from("brands")
      .select("id")
      .eq("workspace_id", input.workspaceId)
      .neq("status", "archived");
    const ids = (wsBrands ?? []).map((b) => b.id);
    const { data: wsAccs } = ids.length
      ? await admin.from("social_accounts").select("id,metadata").in("brand_id", ids)
      : { data: [] };
    const wsActiveCount = (wsAccs ?? []).filter((a) => {
      const m = a.metadata && typeof a.metadata === "object" && !Array.isArray(a.metadata)
        ? (a.metadata as Record<string, unknown>)
        : null;
      return m?.brandmindArchived !== true;
    }).length;
    if (poolRes === null || (typeof poolRes === "number" && wsActiveCount < poolRes)) {
      return { allowed: true, used, limit: brandLimit, sharedPoolAvailable: true };
    }
  }

  return {
    allowed: false,
    used,
    limit: brandLimit,
    sharedPoolAvailable: false,
    message: `This brand has reached its ${brandLimit} social account limit (${used}/${brandLimit}). Add a brand social-account extension or upgrade without affecting your existing connections.`,
  };
}

export async function checkWorkspaceBrandCreationCapacity(workspaceId: string): Promise<{
  allowed: boolean;
  used: number;
  limit: number | null;
  message?: string;
}> {
  const admin = createAdminClient();
  const [subRes, plansRes, extRes, customRes, brandsRes] = await Promise.all([
    admin
      .from("brandmind_workspace_subscriptions")
      .select("plan_key,payment_status,trial_ends_at,grace_ends_at")
      .eq("workspace_id", workspaceId)
      .maybeSingle(),
    admin.from("arstar_plans").select("*"),
    admin
      .from("arstar_extension_grants")
      .select("id,extension_key,units,starts_at,expires_at,revoked_at,scope_type,target_brand_id")
      .eq("workspace_id", workspaceId),
    admin.from("arstar_workspace_custom_policies").select("brand_limit").eq("workspace_id", workspaceId).maybeSingle(),
    admin.from("brands").select("id").eq("workspace_id", workspaceId).neq("status", "archived"),
  ]);

  const resolved = resolveEffectivePlanKey({
    planKey: subRes.data?.plan_key ?? "free",
    paymentStatus: subRes.data?.payment_status ?? "free",
    trialEndsAt: subRes.data?.trial_ends_at ?? null,
    graceEndsAt: subRes.data?.grace_ends_at ?? null,
  });

  const used = (brandsRes.data ?? []).length;
  if (resolved.key === "legacy") {
    return { allowed: true, used, limit: null };
  }

  const planRecord = ((plansRes.data ?? []) as PlanRecord[]).find((p) => p.key === resolved.key) ?? DEFAULT_FREE_PLAN;
  const baseLimit = resolved.key === "custom" && typeof customRes.data?.brand_limit === "number"
    ? customRes.data.brand_limit
    : planRecord.brand_limit;
  const activeExt = filterActiveExtensions((extRes.data ?? []) as ExtensionGrantRecord[]);
  const limit = computeEffectiveLimit(baseLimit, "brands", activeExt);

  if (limit !== null && used >= limit) {
    return {
      allowed: false,
      used,
      limit,
      message: `Your workspace has ${used} active brand${used === 1 ? "" : "s"} out of ${limit} included. Existing brands remain intact; add brand capacity or archive an unused brand before creating another.`,
    };
  }
  return { allowed: true, used, limit };
}
