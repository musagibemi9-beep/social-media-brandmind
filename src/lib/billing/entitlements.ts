import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import { STORAGE_WARNING_THRESHOLDS } from "./arstarcom-offers";
import {
  DEFAULT_FREE_PLAN,
  filterActiveExtensions,
  resolveEffectivePlanKey,
  computeEffectiveLimit,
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
  | {
      allowed: false;
      status: 403 | 503;
      code: "ENTITLEMENT_REQUIRED" | "ENTITLEMENT_VERIFICATION_UNAVAILABLE";
      planKey: PlanKey;
      message: string;
    };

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
    const [{ data: rpcAllowed, error: rpcError }, subRes] = await Promise.all([
      admin.rpc("arstar_entitlement", {
        p_workspace_id: input.workspaceId,
        p_feature: input.feature,
      }),
      admin
        .from("brandmind_workspace_subscriptions")
        .select("plan_key,payment_status,trial_ends_at,grace_ends_at")
        .eq("workspace_id", input.workspaceId)
        .maybeSingle(),
    ]);

    const resolved = subRes.error
      ? { key: "free" as PlanKey, isPaidActive: false }
      : resolveEffectivePlanKey({
          planKey: subRes.data?.plan_key ?? "free",
          paymentStatus: subRes.data?.payment_status ?? "free",
          trialEndsAt: subRes.data?.trial_ends_at ?? null,
          graceEndsAt: subRes.data?.grace_ends_at ?? null,
        });

    if (rpcError) {
      // Production always fails closed when authoritative DB entitlement RPC is unavailable.
      return {
        allowed: false,
        status: 503,
        code: "ENTITLEMENT_VERIFICATION_UNAVAILABLE",
        planKey: resolved.key,
        message: `${input.customLabel ?? input.feature} entitlement verification is temporarily unavailable. Action blocked safely.`,
      };
    }

    if (rpcAllowed === true) {
      return {
        allowed: true,
        planKey: resolved.key,
        reason: resolved.key === "legacy" ? "legacy" : "plan_included",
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
      status: 503,
      code: "ENTITLEMENT_VERIFICATION_UNAVAILABLE",
      planKey: "free",
      message: `${input.customLabel ?? input.feature} entitlement verification is temporarily unavailable.`,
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

  if (brandAccRes.error) {
    return {
      allowed: false,
      used: 0,
      limit: null,
      sharedPoolAvailable: false,
      message: "Social account capacity verification is temporarily unavailable. Please try again.",
    };
  }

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
      limit: !limitRes.error && typeof limitRes.data === "number" ? limitRes.data : null,
      sharedPoolAvailable: false,
    };
  }

  if (limitRes.error) {
    return {
      allowed: false,
      used: activeBrandAccounts.length,
      limit: null,
      sharedPoolAvailable: false,
      message: "Social account capacity verification is temporarily unavailable. Please try again.",
    };
  }

  const used = activeBrandAccounts.length;
  const brandLimit = limitRes.data as number | null;

  if (brandLimit === null || used < brandLimit) {
    return { allowed: true, used, limit: brandLimit, sharedPoolAvailable: false };
  }

  // Check explicit shared-capacity extensions across the workspace.
  const { data: sharedGrants, error: sharedGrantError } = await admin
    .from("arstar_extension_grants")
    .select("id,extension_key,units,starts_at,expires_at,revoked_at,scope_type,target_brand_id")
    .eq("workspace_id", input.workspaceId)
    .eq("extension_key", "socialAccounts")
    .eq("scope_type", "shared_capacity");

  if (sharedGrantError) {
    return {
      allowed: false,
      used,
      limit: brandLimit,
      sharedPoolAvailable: false,
      message: "Social account capacity verification is temporarily unavailable. Please try again.",
    };
  }

  const activeShared = filterActiveExtensions((sharedGrants ?? []) as ExtensionGrantRecord[]);
  const sharedUnits = activeShared.reduce((s, g) => s + g.units, 0);

  if (sharedUnits > 0) {
    const [poolRes, wsBrandsRes] = await Promise.all([
      admin.rpc("arstar_plan_limit", {
        p_workspace_id: input.workspaceId,
        p_metric: "accounts",
      }),
      admin
        .from("brands")
        .select("id")
        .eq("workspace_id", input.workspaceId)
        .neq("status", "archived"),
    ]);

    if (poolRes.error || wsBrandsRes.error) {
      return {
        allowed: false,
        used,
        limit: brandLimit,
        sharedPoolAvailable: false,
        message: "Social account capacity verification is temporarily unavailable. Please try again.",
      };
    }

    const ids = (wsBrandsRes.data ?? []).map((b) => b.id);
    const { data: wsAccs, error: wsAccError } = ids.length
      ? await admin.from("social_accounts").select("id,metadata").in("brand_id", ids)
      : { data: [], error: null };

    if (wsAccError) {
      return {
        allowed: false,
        used,
        limit: brandLimit,
        sharedPoolAvailable: false,
        message: "Social account capacity verification is temporarily unavailable. Please try again.",
      };
    }

    const wsActiveCount = (wsAccs ?? []).filter((a) => {
      const m = a.metadata && typeof a.metadata === "object" && !Array.isArray(a.metadata)
        ? (a.metadata as Record<string, unknown>)
        : null;
      return m?.brandmindArchived !== true;
    }).length;

    const effectivePool = poolRes.data === null ? null : Number(poolRes.data);
    if (effectivePool !== null && (!Number.isFinite(effectivePool) || effectivePool < 0)) {
      return {
        allowed: false,
        used,
        limit: brandLimit,
        sharedPoolAvailable: false,
        message: "Social account pool verification returned an invalid limit.",
      };
    }

    if (effectivePool === null || wsActiveCount < effectivePool) {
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

export async function checkWorkspacePublicationAllowance(
  workspaceId: string,
  incomingCount = 1,
  options?: { targetDateIso?: string | null; excludeTargetIds?: string[]; includeQueued?: boolean },
): Promise<
  | { ok: true; used: number; limit: number | null; remaining: number | null }
  | {
      ok: false;
      status: 429 | 503;
      reason: "limit_reached" | "unavailable";
      code: "PUBLICATION_LIMIT_REACHED" | "PUBLICATION_QUOTA_UNAVAILABLE";
      used: number | null;
      limit: number | null;
      message: string;
    }
> {
  try {
    const admin = createAdminClient();
    const now = new Date();
    const nowIso = now.toISOString();
    const targetMs = options?.targetDateIso ? Date.parse(options.targetDateIso) : NaN;
    const targetDate = Number.isFinite(targetMs) ? new Date(targetMs) : now;
    const monthStart = new Date(Date.UTC(targetDate.getUTCFullYear(), targetDate.getUTCMonth(), 1)).toISOString();
    const monthEnd = new Date(Date.UTC(targetDate.getUTCFullYear(), targetDate.getUTCMonth() + 1, 1)).toISOString();
    const isCurrentMonth =
      targetDate.getUTCFullYear() === now.getUTCFullYear() && targetDate.getUTCMonth() === now.getUTCMonth();
    const includeQueued = options?.includeQueued ?? true;

    const [limitRes, usageRes, reservedRes, queuedRes] = await Promise.all([
      admin.rpc("arstar_plan_limit", { p_workspace_id: workspaceId, p_metric: "publications" }),
      admin
        .from("arstar_publication_usage")
        .select("target_id", { count: "exact", head: true })
        .eq("workspace_id", workspaceId)
        .gte("published_at", monthStart)
        .lt("published_at", monthEnd),
      isCurrentMonth
        ? admin
            .from("arstar_publication_reservations")
            .select("units,target_ids")
            .eq("workspace_id", workspaceId)
            .eq("state", "reserved")
            .gt("expires_at", nowIso)
        : Promise.resolve({ data: [], error: null }),
      includeQueued
        ? admin
            .from("content_targets")
            .select("id,content_items!inner(brand_id,brands!inner(workspace_id))")
            .eq("content_items.brands.workspace_id", workspaceId)
            .in("status", ["queued", "publishing"])
            .gte("scheduled_at", monthStart)
            .lt("scheduled_at", monthEnd)
            .limit(2000)
        : Promise.resolve({ data: [], error: null }),
    ]);

    if (limitRes.error || usageRes.error || queuedRes.error) {
      return {
        ok: false,
        status: 503,
        reason: "unavailable",
        code: "PUBLICATION_QUOTA_UNAVAILABLE",
        used: null,
        limit: null,
        message: "Monthly publication allowance verification is temporarily unavailable. No post was sent.",
      };
    }

    if (reservedRes.error && reservedRes.error.code !== "42P01" && reservedRes.error.code !== "PGRST205") {
      return {
        ok: false,
        status: 503,
        reason: "unavailable",
        code: "PUBLICATION_QUOTA_UNAVAILABLE",
        used: null,
        limit: null,
        message: "Active publication reservation verification is temporarily unavailable. No post was sent.",
      };
    }

    const reservedTargetIds = new Set<string>();
    const excludeTargetIds = new Set(options?.excludeTargetIds ?? []);
    let reservedUnits = 0;
    for (const row of reservedRes.data ?? []) {
      const targetIds = Array.isArray((row as { target_ids?: unknown }).target_ids)
        ? (row as { target_ids: unknown[] }).target_ids.filter((id): id is string => typeof id === "string")
        : [];
      for (const id of targetIds) reservedTargetIds.add(id);
      reservedUnits += typeof row.units === "number" && row.units > 0 ? row.units : 0;
    }

    const queuedBacklog = (queuedRes.data ?? []).filter((row) => {
      const id = typeof (row as { id?: unknown }).id === "string" ? (row as { id: string }).id : "";
      return !id || (!reservedTargetIds.has(id) && !excludeTargetIds.has(id));
    }).length;

    const used = (usageRes.count ?? 0) + reservedUnits + queuedBacklog;
    const limit = limitRes.data === null ? null : Number(limitRes.data);
    if (limit !== null && (!Number.isFinite(limit) || limit < 0)) {
      return {
        ok: false,
        status: 503,
        reason: "unavailable",
        code: "PUBLICATION_QUOTA_UNAVAILABLE",
        used,
        limit: null,
        message: "Monthly publication allowance verification returned an invalid limit.",
      };
    }

    if (limit !== null && used + Math.max(1, incomingCount) > limit) {
      const remaining = Math.max(0, limit - used);
      return {
        ok: false,
        status: 429,
        reason: "limit_reached",
        code: "PUBLICATION_LIMIT_REACHED",
        used,
        limit,
        message:
          remaining === 0
            ? `Monthly publication allowance (${limit}/month UTC) reached (${used}/${limit}). Existing scheduled and published posts remain safe; add publication capacity or upgrade to publish more.`
            : `Only ${remaining} monthly publication${remaining === 1 ? "" : "s"} remain out of ${limit} (${used}/${limit} used this UTC month), fewer than the ${incomingCount} selected destination${incomingCount === 1 ? "" : "s"}.`,
      };
    }

    return {
      ok: true,
      used,
      limit,
      remaining: limit === null ? null : Math.max(0, limit - used),
    };
  } catch {
    return {
      ok: false,
      status: 503,
      reason: "unavailable",
      code: "PUBLICATION_QUOTA_UNAVAILABLE",
      used: null,
      limit: null,
      message: "Monthly publication allowance verification is temporarily unavailable. No post was sent.",
    };
  }
}

export async function reserveWorkspacePublicationQuota(input: {
  workspaceId: string;
  targetIds: string[];
  requestKey: string;
  ttlSeconds?: number;
}): Promise<
  | { ok: true; reservationId: string | null; idempotent: boolean }
  | {
      ok: false;
      status: 429 | 503;
      code: "PUBLICATION_LIMIT_REACHED" | "PUBLICATION_QUOTA_UNAVAILABLE";
      message: string;
    }
> {
  if (!input.workspaceId || !input.targetIds.length || !input.requestKey) {
    return {
      ok: false,
      status: 503,
      code: "PUBLICATION_QUOTA_UNAVAILABLE",
      message: "Invalid publication reservation parameters.",
    };
  }
  try {
    const admin = createAdminClient();
    const { data, error } = await admin.rpc("arstar_reserve_publication_slots", {
      p_workspace_id: input.workspaceId,
      p_target_ids: input.targetIds,
      p_request_key: input.requestKey,
      p_ttl_seconds: input.ttlSeconds ?? 300,
    });
    if (error) {
      if (error.code === "P0001" || /PUBLICATION_LIMIT_REACHED/i.test(error.message ?? "")) {
        return {
          ok: false,
          status: 429,
          code: "PUBLICATION_LIMIT_REACHED",
          message:
            error.message ||
            "Monthly publication allowance reached for this workspace. Existing posts remain safe; add capacity or upgrade to publish more.",
        };
      }
      return {
        ok: false,
        status: 503,
        code: "PUBLICATION_QUOTA_UNAVAILABLE",
        message: "Authoritative publication reservation is temporarily unavailable. No post was sent.",
      };
    }
    const obj = data && typeof data === "object" && !Array.isArray(data) ? (data as Record<string, unknown>) : {};
    if (obj.reserved !== true) {
      return {
        ok: false,
        status: 429,
        code: "PUBLICATION_LIMIT_REACHED",
        message: "Monthly publication allowance reached for this workspace.",
      };
    }
    return {
      ok: true,
      reservationId: typeof obj.reservationId === "string" ? obj.reservationId : null,
      idempotent: obj.idempotent === true,
    };
  } catch {
    return {
      ok: false,
      status: 503,
      code: "PUBLICATION_QUOTA_UNAVAILABLE",
      message: "Authoritative publication reservation is temporarily unavailable. No post was sent.",
    };
  }
}

export async function settleWorkspacePublicationQuota(input: {
  workspaceId: string;
  requestKey: string;
  state: "committed" | "released";
}): Promise<void> {
  if (!input.workspaceId || !input.requestKey) return;
  try {
    const admin = createAdminClient();
    await admin.rpc("arstar_settle_publication_reservation", {
      p_workspace_id: input.workspaceId,
      p_request_key: input.requestKey,
      p_state: input.state,
    });
  } catch {
    // TTL expiration in Postgres safely frees uncommitted reservations on unexpected crashes.
  }
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function verifyOAuthStartSocialSlotCapacity(input: {
  brandId: string;
  workspaceId: string;
  platform: string;
  reconnectAccountId?: string | null;
}): Promise<{ allowed: boolean; used?: number; limit?: number | null; message?: string }> {
  const admin = createAdminClient();
  const reconnectId = typeof input.reconnectAccountId === "string" ? input.reconnectAccountId.trim() : "";

  if (reconnectId && UUID_RE.test(reconnectId)) {
    const { data: existing, error } = await admin
      .from("social_accounts")
      .select("id,brand_id,platform,metadata")
      .eq("id", reconnectId)
      .eq("brand_id", input.brandId)
      .maybeSingle();

    if (!error && existing) {
      const meta =
        existing.metadata && typeof existing.metadata === "object" && !Array.isArray(existing.metadata)
          ? (existing.metadata as Record<string, unknown>)
          : null;
      const compatiblePlatform =
        existing.platform === input.platform ||
        (input.platform === "facebook" && existing.platform === "instagram");
      if (meta?.brandmindArchived !== true && compatiblePlatform) {
        return { allowed: true };
      }
    }
  }

  return checkBrandSocialSlotCapacity({
    brandId: input.brandId,
    workspaceId: input.workspaceId,
  });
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

  if (subRes.error || plansRes.error || extRes.error || customRes.error || brandsRes.error) {
    return {
      allowed: false,
      used: 0,
      limit: null,
      message: "Workspace brand capacity verification is temporarily unavailable. Existing brands remain safe.",
    };
  }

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

export type CreativeTrialResult = {
  allowed: boolean;
  remainingUses: number;
  limit: number;
  message?: string;
};

const CREATIVE_TRIAL_EXTENSION_KEY = "creative_trial";
const CREATIVE_TRIAL_DEFAULT_UNITS = 7;

export async function checkCreativeTrialAllowance(workspaceId: string): Promise<CreativeTrialResult> {
  try {
    const admin = createAdminClient();
    const { data: grants, error } = await admin
      .from("arstar_extension_grants")
      .select("id,extension_key,units,starts_at,expires_at,revoked_at,scope_type,target_brand_id")
      .eq("workspace_id", workspaceId)
      .eq("extension_key", CREATIVE_TRIAL_EXTENSION_KEY)
      .is("revoked_at", null);

    if (error) throw error;

    const active = filterActiveExtensions((grants ?? []) as ExtensionGrantRecord[]);
    const totalUnits = active.reduce((sum, g) => sum + (Number.isFinite(g.units) ? g.units : 0), 0);

    if (totalUnits <= 0) {
      return {
        allowed: false,
        remainingUses: 0,
        limit: CREATIVE_TRIAL_DEFAULT_UNITS,
        message: "Creative import trial allowance exhausted. Upgrade or add a creative extensions pack to continue importing from cloud and creative apps.",
      };
    }

    return {
      allowed: true,
      remainingUses: totalUnits,
      limit: CREATIVE_TRIAL_DEFAULT_UNITS,
    };
  } catch {
    return {
      allowed: false,
      remainingUses: 0,
      limit: CREATIVE_TRIAL_DEFAULT_UNITS,
      message: "Creative import trial verification is temporarily unavailable. Import blocked safely.",
    };
  }
}

export async function deductCreativeTrialUse(workspaceId: string): Promise<{ success: boolean; remainingUses: number }> {
  try {
    const admin = createAdminClient();
    const { data: grants, error } = await admin
      .from("arstar_extension_grants")
      .select("id,units,expires_at")
      .eq("workspace_id", workspaceId)
      .eq("extension_key", CREATIVE_TRIAL_EXTENSION_KEY)
      .is("revoked_at", null)
      .order("expires_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error || !grants) {
      return { success: false, remainingUses: 0 };
    }

    const currentUnits = Number.isFinite(grants.units) ? grants.units : 0;
    if (currentUnits <= 0) {
      return { success: false, remainingUses: 0 };
    }

    const { error: updateError } = await admin
      .from("arstar_extension_grants")
      .update({ units: currentUnits - 1 })
      .eq("id", grants.id);

    if (updateError) throw updateError;

    return { success: true, remainingUses: currentUnits - 1 };
  } catch {
    return { success: false, remainingUses: 0 };
  }
}
