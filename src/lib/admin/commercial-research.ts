import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import { STORAGE_PACKAGES } from "@/lib/billing/arstarcom-offers";
import {
  classifySubscriptionAccess,
  resolveEffectivePlanKey,
} from "@/lib/billing/workspace-usage-math";

export const INFRA_COST_ASSUMPTIONS = {
  costSource: "estimated_model" as const,
  providerInvoiceAvailable: false as const,
  methodologyNote:
    "Estimated unit economics computed from measured DB counters and storage bytes using published Supabase & Cloudflare R2 reference tariffs — NOT actual provider billing invoices.",
  supabaseStoragePerGbMonthUsd: 0.021,
  supabaseEgressPerGbUsd: 0.09,
  r2StoragePerGbMonthUsd: 0.015,
  r2EgressPerGbUsd: 0,
  r2ClassAPerMillionUsd: 4.5,
  r2ClassBPerMillionUsd: 0.36,
  aiActionEstimatedUnitUsd: 0.004,
  supportTicketEstimatedCostUsd: 1.5,
  backupMonthlyBaseUsd: 5.0,
} as const;

export function estimateStorageMonthlyComparison(input: {
  storedBytes: number;
  monthlyEgressBytes: number;
  monthlyUploadOps: number;
  monthlyReadOps: number;
}) {
  const storedGiB = input.storedBytes / (1024 * 1024 * 1024);
  const egressGiB = input.monthlyEgressBytes / (1024 * 1024 * 1024);

  const supabaseStorageUsd = storedGiB * INFRA_COST_ASSUMPTIONS.supabaseStoragePerGbMonthUsd;
  const supabaseEgressUsd = egressGiB * INFRA_COST_ASSUMPTIONS.supabaseEgressPerGbUsd;
  const supabaseTotalUsd = supabaseStorageUsd + supabaseEgressUsd;

  const r2StorageUsd = storedGiB * INFRA_COST_ASSUMPTIONS.r2StoragePerGbMonthUsd;
  const r2OpsUsd =
    (input.monthlyUploadOps / 1_000_000) * INFRA_COST_ASSUMPTIONS.r2ClassAPerMillionUsd +
    (input.monthlyReadOps / 1_000_000) * INFRA_COST_ASSUMPTIONS.r2ClassBPerMillionUsd;
  const r2TotalUsd = r2StorageUsd + r2OpsUsd;

  return {
    storedGiB: Math.round(storedGiB * 10000) / 10000,
    egressGiB: Math.round(egressGiB * 10000) / 10000,
    supabaseEstimatedUsd: Math.round(supabaseTotalUsd * 10000) / 10000,
    r2EstimatedUsd: Math.round(r2TotalUsd * 10000) / 10000,
    monthlySavingsWithR2Usd: Math.round((supabaseTotalUsd - r2TotalUsd) * 10000) / 10000,
    costSource: INFRA_COST_ASSUMPTIONS.costSource,
  };
}

export function isInternalOrSyntheticAccount(input: {
  isInternalTestFlag?: boolean | null;
  workspaceName?: string | null;
  ownerEmail?: string | null;
}): boolean {
  if (input.isInternalTestFlag === true) return true;
  const email = (input.ownerEmail || "").toLowerCase().trim();
  if (
    email.endsWith("@synthetic.invalid") ||
    email.endsWith("@brandmind.test") ||
    email.endsWith("@example.com") ||
    email.includes("+test@")
  ) {
    return true;
  }
  const wsName = (input.workspaceName || "").toLowerCase();
  return wsName.includes("synthetic studio") || wsName.startsWith("p3 ") || wsName.startsWith("p4 ");
}

export async function getAdminCommercialResearchReport() {
  const admin = createAdminClient();
  const unavailableMetrics: string[] = [];

  const now = new Date();
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();
  const periodDate = monthStart.slice(0, 10);

  const [
    workspacesRes,
    profilesRes,
    subsRes,
    plansRes,
    brandsRes,
    assetsRes,
    transferRes,
    countersRes,
    supportRes,
    contentRes,
    leadsRes,
    runsRes,
    cseRes,
    prefsRes,
    researchPkgRes,
    backupsRes,
  ] = await Promise.all([
    admin.from("workspaces").select("id, name, owner_id, is_internal_test, created_at").order("created_at", { ascending: false }).limit(2000),
    admin.from("profiles").select("id, email").limit(5000),
    admin.from("brandmind_workspace_subscriptions").select("workspace_id, plan_key, payment_status, access_grant_source, provider_subscription_id, payment_verified_at, trial_ends_at, grace_ends_at").limit(5000),
    admin.from("arstar_plans").select("key, name, storage_mb, ai_action_limit, publication_limit").limit(50),
    admin.from("brands").select("id, workspace_id, status, created_at").limit(5000),
    admin.from("brand_assets").select("id, brand_id, storage_path, metadata, created_at").limit(5000),
    admin.from("arstar_storage_transfer_events").select("workspace_id, operation, bytes_transferred, cache_status, created_at").gte("created_at", monthStart).limit(10000),
    admin.from("arstar_usage_counters").select("workspace_id, metric, used, period_start").eq("period_start", periodDate).limit(5000),
    admin.from("brandmind_support_requests").select("id, workspace_id, status, csat_rating, first_response_at, created_at").limit(5000),
    admin.from("content_items").select("id, brand_id, status, created_at, published_at").limit(10000),
    admin.from("brandmind_crm_leads").select("id, brand_id, outcome_type, outcome_value, created_at").limit(10000),
    admin.from("arstar_assistant_runs").select("id, workspace_id, status, created_at").limit(5000),
    admin.from("arstar_cse_recommendations").select("id, workspace_id, recommendation_key, status").limit(5000),
    admin.from("arstar_user_preferences").select("user_id, onboarding_skipped_steps, first_value_at").limit(5000),
    admin.from("arstar_storage_package_research").select("*").order("storage_gib", { ascending: true }),
    admin.from("arstar_media_backup_manifests").select("*").order("created_at", { ascending: false }).limit(25),
  ]);

  if (workspacesRes.error) unavailableMetrics.push("workspaces");
  if (assetsRes.error) unavailableMetrics.push("brand_assets");
  if (transferRes.error) unavailableMetrics.push("arstar_storage_transfer_events");
  if (countersRes.error) unavailableMetrics.push("arstar_usage_counters");
  if (supportRes.error) unavailableMetrics.push("brandmind_support_requests");
  if (contentRes.error) unavailableMetrics.push("content_items");
  if (leadsRes.error) unavailableMetrics.push("brandmind_crm_leads");
  if (runsRes.error) unavailableMetrics.push("arstar_assistant_runs");
  if (cseRes.error) unavailableMetrics.push("arstar_cse_recommendations");

  const profileEmail = new Map((profilesRes.data ?? []).map((p) => [p.id, p.email]));
  const planMeta = new Map((plansRes.data ?? []).map((p) => [p.key, p]));
  const subByWs = new Map((subsRes.data ?? []).map((s) => [s.workspace_id, s]));

  const brandToWs = new Map<string, string>();
  const brandsByWs = new Map<string, number>();
  for (const b of brandsRes.data ?? []) {
    brandToWs.set(b.id, b.workspace_id);
    if (b.status !== "archived") {
      brandsByWs.set(b.workspace_id, (brandsByWs.get(b.workspace_id) ?? 0) + 1);
    }
  }

  // Storage usage per workspace from brand_assets metadata + storage RPC where small workspace list
  const storedBytesByWs = new Map<string, number>();
  const assetCountByWs = new Map<string, number>();
  for (const a of assetsRes.data ?? []) {
    const wsId = brandToWs.get(a.brand_id);
    if (!wsId) continue;
    const meta = a.metadata && typeof a.metadata === "object" && !Array.isArray(a.metadata)
      ? (a.metadata as Record<string, unknown>)
      : {};
    const sz = typeof meta.size === "number" && Number.isFinite(meta.size) ? Math.max(0, meta.size) : 0;
    storedBytesByWs.set(wsId, (storedBytesByWs.get(wsId) ?? 0) + sz);
    assetCountByWs.set(wsId, (assetCountByWs.get(wsId) ?? 0) + 1);
  }

  // Storage transfer ops & cache efficiency
  const transferStatsByWs = new Map<
    string,
    { uploads: number; downloads: number; egressBytes: number; ops: number; cacheHits: number; cacheMisses: number }
  >();
  let totalMonthlyUploads = 0;
  let totalMonthlyDownloads = 0;
  let totalMonthlyEgressBytes = 0;
  let totalMonthlyOps = 0;
  let totalCacheHits = 0;
  let totalCacheMeasured = 0;

  for (const ev of transferRes.data ?? []) {
    const cur = transferStatsByWs.get(ev.workspace_id) ?? {
      uploads: 0,
      downloads: 0,
      egressBytes: 0,
      ops: 0,
      cacheHits: 0,
      cacheMisses: 0,
    };
    cur.ops += 1;
    totalMonthlyOps += 1;
    if (ev.operation === "upload") {
      cur.uploads += 1;
      totalMonthlyUploads += 1;
    } else if (ev.operation === "download" || ev.operation === "signed_url") {
      cur.downloads += 1;
      totalMonthlyDownloads += 1;
      cur.egressBytes += Number(ev.bytes_transferred || 0);
      totalMonthlyEgressBytes += Number(ev.bytes_transferred || 0);
    }
    if (ev.cache_status === "hit") {
      cur.cacheHits += 1;
      totalCacheHits += 1;
      totalCacheMeasured += 1;
    } else if (ev.cache_status === "miss" || ev.cache_status === "origin") {
      cur.cacheMisses += 1;
      totalCacheMeasured += 1;
    }
    transferStatsByWs.set(ev.workspace_id, cur);
  }

  // AI consumption per workspace
  const aiUsedByWs = new Map<string, number>();
  let totalAiActionsThisMonth = 0;
  for (const c of countersRes.data ?? []) {
    if (c.metric === "ai_actions") {
      aiUsedByWs.set(c.workspace_id, (aiUsedByWs.get(c.workspace_id) ?? 0) + Number(c.used || 0));
      totalAiActionsThisMonth += Number(c.used || 0);
    }
  }

  // Support workload per workspace + response hours + CSAT
  const ticketsByWs = new Map<string, number>();
  let totalTickets = 0;
  let openTickets = 0;
  const responseHours: number[] = [];
  const csatValues: number[] = [];
  for (const t of supportRes.data ?? []) {
    totalTickets += 1;
    if (["new", "in_progress", "awaiting_customer"].includes(t.status)) openTickets += 1;
    if (t.workspace_id) ticketsByWs.set(t.workspace_id, (ticketsByWs.get(t.workspace_id) ?? 0) + 1);
    if (typeof t.csat_rating === "number") csatValues.push(t.csat_rating);
    if (t.first_response_at && t.created_at) {
      const diffHrs = (Date.parse(t.first_response_at) - Date.parse(t.created_at)) / 3600_000;
      if (Number.isFinite(diffHrs) && diffHrs >= 0) responseHours.push(diffHrs);
    }
  }

  // Real workflows & outcomes mapped back to workspaces
  const realWorkflowTimestampByWs = new Map<string, number[]>();
  const meaningfulContentByWs = new Map<string, number>();
  for (const c of contentRes.data ?? []) {
    const wsId = brandToWs.get(c.brand_id);
    if (!wsId) continue;
    meaningfulContentByWs.set(wsId, (meaningfulContentByWs.get(wsId) ?? 0) + 1);
    const ts = Date.parse(c.published_at || c.created_at);
    if (Number.isFinite(ts)) {
      const arr = realWorkflowTimestampByWs.get(wsId) ?? [];
      arr.push(ts);
      realWorkflowTimestampByWs.set(wsId, arr);
    }
  }

  const leadsByWs = new Map<string, number>();
  const outcomesByWs = new Map<string, { count: number; totalValue: number }>();
  for (const l of leadsRes.data ?? []) {
    const wsId = brandToWs.get(l.brand_id);
    if (!wsId) continue;
    leadsByWs.set(wsId, (leadsByWs.get(wsId) ?? 0) + 1);
    if (l.outcome_type) {
      const cur = outcomesByWs.get(wsId) ?? { count: 0, totalValue: 0 };
      cur.count += 1;
      cur.totalValue += Number(l.outcome_value || 0);
      outcomesByWs.set(wsId, cur);
    }
    const ts = Date.parse(l.created_at);
    if (Number.isFinite(ts)) {
      const arr = realWorkflowTimestampByWs.get(wsId) ?? [];
      arr.push(ts);
      realWorkflowTimestampByWs.set(wsId, arr);
    }
  }

  const completedRunsByWs = new Map<string, number>();
  for (const r of runsRes.data ?? []) {
    if (r.status === "completed") {
      completedRunsByWs.set(r.workspace_id, (completedRunsByWs.get(r.workspace_id) ?? 0) + 1);
      const ts = Date.parse(r.created_at);
      if (Number.isFinite(ts)) {
        const arr = realWorkflowTimestampByWs.get(r.workspace_id) ?? [];
        arr.push(ts);
        realWorkflowTimestampByWs.set(r.workspace_id, arr);
      }
    }
  }

  const prefByUser = new Map((prefsRes.data ?? []).map((p) => [p.user_id, p]));

  type WorkspaceResearchRow = {
    workspaceId: string;
    name: string;
    isInternal: boolean;
    planKey: string;
    accessClassification: string;
    isVerifiedPaid: boolean;
    storedBytes: number;
    allocatedMb: number;
    assetCount: number;
    monthlyUploads: number;
    monthlyDownloads: number;
    monthlyEgressBytes: number;
    aiActionsUsed: number;
    supportTickets: number;
    estimatedMonthlyCostUsd: number;
    isActivated: boolean;
    meaningfulWorkflows: number;
    recordedOutcomes: number;
    recordedOutcomeValue: number;
    timeToFirstValueHours: number | null;
    createdMs: number;
    latestActivityMs: number;
  };

  // Segment workspaces cleanly into real customer orgs vs internal/synthetic test orgs
  const workspaces = workspacesRes.data ?? [];
  const realOrgs: WorkspaceResearchRow[] = [];
  const internalOrgs: WorkspaceResearchRow[] = [];
  const tierCosts = new Map<string, { category: string; workspaces: number; estimatedMonthlyUsd: number; storedBytes: number }>();
  let totalStoredBytesAll = 0;
  let totalAllocatedMbAll = 0;

  for (const ws of workspaces) {
    const email = profileEmail.get(ws.owner_id) ?? null;
    const isInternal = isInternalOrSyntheticAccount({
      isInternalTestFlag: ws.is_internal_test,
      workspaceName: ws.name,
      ownerEmail: email,
    });
    const sub = subByWs.get(ws.id);
    const resolvedPlan = resolveEffectivePlanKey({
      planKey: sub?.plan_key ?? "free",
      paymentStatus: sub?.payment_status ?? "free",
      trialEndsAt: sub?.trial_ends_at ?? null,
      graceEndsAt: sub?.grace_ends_at ?? null,
    });
    const accessClass = classifySubscriptionAccess({
      planKey: sub?.plan_key ?? "free",
      paymentStatus: sub?.payment_status ?? "free",
      accessGrantSource: sub?.access_grant_source ?? null,
      providerSubscriptionId: sub?.provider_subscription_id ?? null,
      paymentVerifiedAt: sub?.payment_verified_at ?? null,
      trialEndsAt: sub?.trial_ends_at ?? null,
      graceEndsAt: sub?.grace_ends_at ?? null,
    });

    const planInfo = planMeta.get(resolvedPlan.key);
    const allocatedMb = typeof planInfo?.storage_mb === "number" ? planInfo.storage_mb : 100;
    const storedBytes = storedBytesByWs.get(ws.id) ?? 0;
    const tr = transferStatsByWs.get(ws.id) ?? { uploads: 0, downloads: 0, egressBytes: 0, ops: 0, cacheHits: 0, cacheMisses: 0 };
    const aiUsed = aiUsedByWs.get(ws.id) ?? 0;
    const ticketCount = ticketsByWs.get(ws.id) ?? 0;
    const storageCost = estimateStorageMonthlyComparison({
      storedBytes,
      monthlyEgressBytes: tr.egressBytes,
      monthlyUploadOps: tr.uploads,
      monthlyReadOps: tr.downloads,
    });
    const aiEstUsd = aiUsed * INFRA_COST_ASSUMPTIONS.aiActionEstimatedUnitUsd;
    const supportEstUsd = ticketCount * INFRA_COST_ASSUMPTIONS.supportTicketEstimatedCostUsd;
    const totalEstUsd = Math.round((storageCost.supabaseEstimatedUsd + aiEstUsd + supportEstUsd) * 100) / 100;

    totalStoredBytesAll += storedBytes;
    totalAllocatedMbAll += allocatedMb;

    const tierBucket = `${resolvedPlan.key}:${accessClass.accessSource}`;
    const existingTier = tierCosts.get(tierBucket) ?? {
      category: `${resolvedPlan.key.toUpperCase()} (${accessClass.displayBadge})`,
      workspaces: 0,
      estimatedMonthlyUsd: 0,
      storedBytes: 0,
    };
    existingTier.workspaces += 1;
    existingTier.estimatedMonthlyUsd = Math.round((existingTier.estimatedMonthlyUsd + totalEstUsd) * 100) / 100;
    existingTier.storedBytes += storedBytes;
    tierCosts.set(tierBucket, existingTier);

    const activeBrands = brandsByWs.get(ws.id) ?? 0;
    const contentCount = meaningfulContentByWs.get(ws.id) ?? 0;
    const leadCount = leadsByWs.get(ws.id) ?? 0;
    const runCount = completedRunsByWs.get(ws.id) ?? 0;
    // STRICT ACTIVATION DEFINITION: never count registration or synthetic demos as activation!
    // Must have >= 1 active brand AND >= 1 real content item, CRM lead, or completed workflow.
    const isActivated = !isInternal && activeBrands > 0 && (contentCount > 0 || leadCount > 0 || runCount > 0);
    const firstValAt = prefByUser.get(ws.owner_id)?.first_value_at ?? null;
    const timestamps = realWorkflowTimestampByWs.get(ws.id) ?? [];
    const earliestActivityMs = firstValAt
      ? Date.parse(firstValAt)
      : timestamps.length
        ? Math.min(...timestamps)
        : NaN;
    const createdMs = Date.parse(ws.created_at);
    const timeToFirstValueHours =
      Number.isFinite(earliestActivityMs) && Number.isFinite(createdMs) && earliestActivityMs >= createdMs
        ? Math.round(((earliestActivityMs - createdMs) / 3600_000) * 10) / 10
        : null;

    const latestActivityMs = timestamps.length ? Math.max(...timestamps) : createdMs;

    const record = {
      workspaceId: ws.id,
      name: ws.name,
      isInternal,
      planKey: resolvedPlan.key,
      accessClassification: accessClass.displayBadge,
      isVerifiedPaid: accessClass.isVerifiedPaid,
      storedBytes,
      allocatedMb,
      assetCount: assetCountByWs.get(ws.id) ?? 0,
      monthlyUploads: tr.uploads,
      monthlyDownloads: tr.downloads,
      monthlyEgressBytes: tr.egressBytes,
      aiActionsUsed: aiUsed,
      supportTickets: ticketCount,
      estimatedMonthlyCostUsd: totalEstUsd,
      isActivated,
      meaningfulWorkflows: contentCount + leadCount + runCount,
      recordedOutcomes: outcomesByWs.get(ws.id)?.count ?? 0,
      recordedOutcomeValue: outcomesByWs.get(ws.id)?.totalValue ?? 0,
      timeToFirstValueHours,
      createdMs,
      latestActivityMs,
    };

    if (isInternal) internalOrgs.push(record);
    else realOrgs.push(record);
  }

  // Cohort retention 30 / 60 / 90 days across REAL workspaces only
  const nowMs = now.getTime();
  const computeRetention = (days: number) => {
    const eligible = realOrgs.filter((w) => (nowMs - w.createdMs) >= days * 86400_000);
    if (eligible.length === 0) {
      return { days, eligibleOrgs: 0, retainedOrgs: 0, ratePct: null, status: "insufficient_cohort_age" as const };
    }
    const cutoff = nowMs - days * 86400_000;
    const retained = eligible.filter((w) => w.latestActivityMs >= cutoff).length;
    return {
      days,
      eligibleOrgs: eligible.length,
      retainedOrgs: retained,
      ratePct: Math.round((retained / eligible.length) * 100),
      status: "measured" as const,
    };
  };

  const ttfvValues = realOrgs
    .map((w) => w.timeToFirstValueHours)
    .filter((v): v is number => v !== null)
    .sort((a, b) => a - b);
  const medianTtfvHours = ttfvValues.length
    ? ttfvValues[Math.floor(ttfvValues.length / 2)]
    : null;

  const cseRows = cseRes.data ?? [];
  const cseTotal = cseRows.length;
  const cseAdopted = cseRows.filter((r) => r.status === "acted" || r.status === "completed").length;
  const cseDismissed = cseRows.filter((r) => r.status === "dismissed").length;

  const aggregateStorageComparison = estimateStorageMonthlyComparison({
    storedBytes: totalStoredBytesAll,
    monthlyEgressBytes: totalMonthlyEgressBytes,
    monthlyUploadOps: totalMonthlyUploads,
    monthlyReadOps: totalMonthlyDownloads,
  });

  const avgEstimatedCostPerWorkspace = realOrgs.length
    ? Math.round(
        (realOrgs.reduce((sum, w) => sum + w.estimatedMonthlyCostUsd, 0) / realOrgs.length) * 100,
      ) / 100
    : 0;

  return {
    generatedAt: now.toISOString(),
    degraded: unavailableMetrics.length > 0,
    unavailableMetrics,
    costDisclosure: INFRA_COST_ASSUMPTIONS,
    infrastructureEconomics: {
      totalStoredBytes: totalStoredBytesAll,
      totalAllocatedMb: totalAllocatedMbAll,
      utilizationPct: totalAllocatedMbAll > 0
        ? Math.round((totalStoredBytesAll / (totalAllocatedMbAll * 1024 * 1024)) * 1000) / 10
        : 0,
      monthlyUploads: totalMonthlyUploads,
      monthlyDownloads: totalMonthlyDownloads,
      monthlyEgressBytes: totalMonthlyEgressBytes,
      monthlyOperationCount: totalMonthlyOps,
      cacheTelemetry: {
        measuredEvents: totalCacheMeasured,
        cacheHitCount: totalCacheHits,
        cacheHitPct: totalCacheMeasured > 0 ? Math.round((totalCacheHits / totalCacheMeasured) * 100) : null,
      },
      aiActionsConsumedThisMonth: totalAiActionsThisMonth,
      supportWorkload: {
        totalTickets,
        openTickets,
        medianFirstResponseHours: responseHours.length
          ? Math.round(responseHours.sort((a, b) => a - b)[Math.floor(responseHours.length / 2)] * 10) / 10
          : null,
        avgCsat: csatValues.length
          ? Math.round((csatValues.reduce((s, v) => s + v, 0) / csatValues.length) * 10) / 10
          : null,
      },
      avgEstimatedCostPerCustomerUsd: avgEstimatedCostPerWorkspace,
      costByCategory: Array.from(tierCosts.values()),
      hybridStorageComparison: aggregateStorageComparison,
      topWorkspaces: [...realOrgs, ...internalOrgs]
        .sort((a, b) => b.storedBytes - a.storedBytes)
        .slice(0, 15),
    },
    storagePackageResearch:
      (researchPkgRes.data ?? []).length > 0
        ? researchPkgRes.data
        : STORAGE_PACKAGES.map((p) => ({
            key: p.key,
            label: p.label,
            storage_gib: p.storageGiB,
            storage_mib: p.storageMiB,
            research_monthly_usd_cents: p.researchMonthlyUsdCents,
            is_research_only: true,
            is_active_for_billing: false,
            notes: "Reference Team B storage package (inactive for billing)",
          })),
    businessValidation: {
      registeredRealOrgs: realOrgs.length,
      internalTestOrgsExcluded: internalOrgs.length,
      activatedRealOrgs: realOrgs.filter((w) => w.isActivated).length,
      activationRatePct: realOrgs.length
        ? Math.round((realOrgs.filter((w) => w.isActivated).length / realOrgs.length) * 100)
        : 0,
      meaningfulWorkflowsCompleted: realOrgs.reduce((s, w) => s + w.meaningfulWorkflows, 0),
      medianTimeToFirstValueHours: medianTtfvHours,
      retentionCohorts: [computeRetention(30), computeRetention(60), computeRetention(90)],
      customerOutcomes: {
        recordedOutcomesCount: realOrgs.reduce((s, w) => s + w.recordedOutcomes, 0),
        reportedRevenueValue: realOrgs.reduce((s, w) => s + w.recordedOutcomeValue, 0),
        csatCount: csatValues.length,
        avgCsat: csatValues.length
          ? Math.round((csatValues.reduce((s, v) => s + v, 0) / csatValues.length) * 10) / 10
          : null,
      },
      recommendationEffectiveness: {
        recordedEvents: cseTotal,
        adoptedCount: cseAdopted,
        dismissedCount: cseDismissed,
        adoptionRatePct: cseTotal > 0 ? Math.round((cseAdopted / cseTotal) * 100) : null,
      },
      supportRequirementsPerActiveOrg:
        realOrgs.filter((w) => w.isActivated).length > 0
          ? Math.round(
              (realOrgs.reduce((s, w) => s + w.supportTickets, 0) /
                realOrgs.filter((w) => w.isActivated).length) *
                100,
            ) / 100
          : null,
    },
    backupManifests: backupsRes.data ?? [],
  };
}
