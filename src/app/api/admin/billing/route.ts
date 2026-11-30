import { NextResponse } from "next/server";
import {
  extractAdminRequestContext,
  requirePlatformAdmin,
  validateAuditedAdminMutation,
} from "@/lib/admin/platform-admin";
import { getAdminWorkspaceUsageSummary } from "@/lib/billing/workspace-usage";
import { classifySubscriptionAccess } from "@/lib/billing/workspace-usage-math";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const UPGRADE_DECISIONS = new Set(["approved", "rejected", "deferred", "test_granted", "expired"]);
const PAYMENT_STATUSES = new Set([
  "not_configured",
  "pending",
  "active",
  "past_due",
  "cancelled",
  "free",
  "grandfathered",
  "trialing",
  "admin_granted",
]);
const GRANT_SOURCES = new Set([
  "free_default",
  "admin_grant",
  "trial",
  "verified_payment",
  "reseller_manual",
  "legacy_grandfather",
]);
const PLAN_KEYS = new Set(["free", "pro", "plus", "custom", "reseller", "legacy"]);
const EXTENSION_KEYS = new Set([
  "brands",
  "socialAccounts",
  "publications",
  "teamMembers",
  "aiActions",
  "storageMB",
  "campaigns",
  "recurringWorkflows",
  "multiBrandCampaigns",
  "bulkDesign",
  "teamWorkflows",
  "crm",
  "customerEmailDraft",
  "customerEmailSend",
  "customerMessaging",
  "conversionAnalytics",
  "advancedBrand",
]);
const COMPLAINT_STATUSES = new Set(["open", "investigating", "resolved", "dismissed"]);
const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };

function mapTxRpcStatus(message: string): number {
  if (/NOT_FOUND/i.test(message)) return 404;
  if (/PAYMENT_PROOF_REQUIRED|SELF_REVOCATION_FORBIDDEN|UPGRADE_ALREADY_REVIEWED/i.test(message)) return 409;
  if (/Invalid|between|characters/i.test(message)) return 400;
  return 503;
}

export async function GET() {
  const guard = await requirePlatformAdmin("view_billing");
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error, code: guard.code }, { status: guard.status, headers });
  }

  const unavailable: string[] = [];
  try {
    const [upgradesRes, complaintsRes, grantsRes, plansRes, subsRes, researchRes] = await Promise.all([
      guard.admin.from("brandmind_upgrade_requests").select("*").order("created_at", { ascending: false }).limit(100),
      guard.admin.from("arstar_billing_complaints").select("*").order("created_at", { ascending: false }).limit(100),
      guard.admin.from("arstar_extension_grants").select("*").order("created_at", { ascending: false }).limit(100),
      guard.admin
        .from("arstar_plans")
        .select("key, name, tagline, brand_limit, account_limit, storage_mb, publication_limit, ai_action_limit, is_public")
        .order("sort_order", { ascending: true }),
      guard.admin
        .from("brandmind_workspace_subscriptions")
        .select("workspace_id, plan_key, payment_status, access_grant_source, provider_subscription_id, payment_verified_at, trial_ends_at, grace_ends_at, granted_by, grant_reason, updated_at")
        .order("updated_at", { ascending: false })
        .limit(100),
      guard.admin
        .from("arstar_storage_package_research")
        .select("*")
        .order("storage_gib", { ascending: true }),
    ]);

    if (upgradesRes.error) unavailable.push("upgrades");
    if (complaintsRes.error) unavailable.push("complaints");
    if (grantsRes.error) unavailable.push("extensions");
    if (plansRes.error) unavailable.push("plans");
    if (subsRes.error) unavailable.push("subscriptions");
    if (researchRes.error) unavailable.push("storageResearchPackages");

    const subscriptions = (subsRes.data ?? []).map((s) => ({
      ...s,
      classification: classifySubscriptionAccess({
        planKey: s.plan_key,
        paymentStatus: s.payment_status,
        accessGrantSource: s.access_grant_source,
        providerSubscriptionId: s.provider_subscription_id,
        paymentVerifiedAt: s.payment_verified_at,
        trialEndsAt: s.trial_ends_at,
        graceEndsAt: s.grace_ends_at,
      }),
    }));

    return NextResponse.json(
      {
        upgrades: upgradesRes.data ?? [],
        complaints: complaintsRes.data ?? [],
        extensions: grantsRes.data ?? [],
        plans: plansRes.data ?? [],
        subscriptions,
        storageResearchPackages: researchRes.data ?? [],
        degraded: unavailable.length > 0,
        unavailableMetrics: unavailable,
      },
      { headers },
    );
  } catch {
    return NextResponse.json({ error: "Unable to load billing administration queues." }, { status: 503, headers });
  }
}

export async function POST(request: Request) {
  const guard = await requirePlatformAdmin("manage_billing");
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error, code: guard.code }, { status: guard.status, headers });
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400, headers });
  }

  const auditCheck = validateAuditedAdminMutation(body);
  if (!auditCheck.ok) {
    return NextResponse.json({ error: auditCheck.error }, { status: 400, headers });
  }

  const action = typeof body.action === "string" ? body.action : "";
  const ctx = extractAdminRequestContext(request);

  if (action === "review_upgrade") {
    const upgradeId = typeof body.upgradeId === "string" ? body.upgradeId : "";
    const decision = typeof body.decision === "string" ? body.decision : "";
    if (!UUID_RE.test(upgradeId) || !UPGRADE_DECISIONS.has(decision)) {
      return NextResponse.json({ error: "Valid upgradeId and decision are required." }, { status: 400, headers });
    }

    const reviewNote = typeof body.reviewNote === "string" ? body.reviewNote.trim().slice(0, 500) : auditCheck.reason;
    const { data, error } = await guard.admin.rpc("arstar_admin_review_upgrade_tx", {
      p_actor_id: guard.session.userId,
      p_actor_role: guard.session.role,
      p_upgrade_id: upgradeId,
      p_decision: decision,
      p_review_note: reviewNote,
      p_apply_workspace_plan: body.applyWorkspacePlan === true,
      p_reason: auditCheck.reason,
      p_ip_hash: ctx.ipHash,
      p_user_agent: ctx.userAgent,
    });

    if (error || !data) {
      const msg = error?.message || "Unable to review upgrade atomically.";
      return NextResponse.json({ error: msg }, { status: mapTxRpcStatus(msg), headers });
    }

    return NextResponse.json({ ok: true, upgrade: (data as Record<string, unknown>).upgrade }, { headers });
  }

  if (action === "grant_extension") {
    const workspaceId = typeof body.workspaceId === "string" ? body.workspaceId : "";
    const extensionKey = typeof body.extensionKey === "string" ? body.extensionKey : "";
    const scopeType = body.scopeType === "brand" || body.scopeType === "shared_capacity" ? body.scopeType : "workspace";
    const targetBrandId = typeof body.targetBrandId === "string" && UUID_RE.test(body.targetBrandId) ? body.targetBrandId : null;
    const units = typeof body.units === "number" && Number.isInteger(body.units) ? body.units : 1;
    const days = typeof body.days === "number" && Number.isInteger(body.days) ? Math.min(Math.max(body.days, 1), 3650) : 30;

    if (!UUID_RE.test(workspaceId) || !EXTENSION_KEYS.has(extensionKey) || units < 1 || units > 1_000_000) {
      return NextResponse.json({ error: "Valid workspaceId, extensionKey, and positive units are required." }, { status: 400, headers });
    }
    if (scopeType === "brand" && !targetBrandId) {
      return NextResponse.json({ error: "Brand-scoped extensions require targetBrandId." }, { status: 400, headers });
    }

    const { data, error } = await guard.admin.rpc("arstar_admin_grant_extension_tx", {
      p_actor_id: guard.session.userId,
      p_actor_role: guard.session.role,
      p_workspace_id: workspaceId,
      p_extension_key: extensionKey,
      p_units: units,
      p_days: days,
      p_scope_type: scopeType,
      p_target_brand_id: scopeType === "brand" ? targetBrandId : null,
      p_audit_note: typeof body.auditNote === "string" ? body.auditNote.slice(0, 300) : auditCheck.reason,
      p_reason: auditCheck.reason,
      p_ip_hash: ctx.ipHash,
      p_user_agent: ctx.userAgent,
    });

    if (error || !data) {
      const msg = error?.message || "Unable to create extension grant.";
      return NextResponse.json({ error: msg }, { status: mapTxRpcStatus(msg), headers });
    }

    const summary = await getAdminWorkspaceUsageSummary(guard.admin, workspaceId).catch(() => null);
    return NextResponse.json({ ok: true, grant: (data as Record<string, unknown>).grant, summary }, { status: 201, headers });
  }

  if (action === "revoke_extension") {
    const grantId = typeof body.grantId === "string" ? body.grantId : "";
    if (!UUID_RE.test(grantId)) {
      return NextResponse.json({ error: "Valid grantId is required." }, { status: 400, headers });
    }

    const { data, error } = await guard.admin.rpc("arstar_admin_revoke_extension_tx", {
      p_actor_id: guard.session.userId,
      p_actor_role: guard.session.role,
      p_grant_id: grantId,
      p_reason: auditCheck.reason,
      p_ip_hash: ctx.ipHash,
      p_user_agent: ctx.userAgent,
    });

    if (error || !data) {
      const msg = error?.message || "Unable to revoke extension grant.";
      return NextResponse.json({ error: msg }, { status: mapTxRpcStatus(msg), headers });
    }

    return NextResponse.json({ ok: true, grant: (data as Record<string, unknown>).grant }, { headers });
  }

  if (action === "set_subscription") {
    const workspaceId = typeof body.workspaceId === "string" ? body.workspaceId : "";
    const planKey = typeof body.planKey === "string" ? body.planKey : "";
    const requestedStatus = typeof body.paymentStatus === "string" ? body.paymentStatus : "admin_granted";
    const requestedGrantSource = typeof body.accessGrantSource === "string" ? body.accessGrantSource : "";

    if (!UUID_RE.test(workspaceId) || !PLAN_KEYS.has(planKey) || !PAYMENT_STATUSES.has(requestedStatus)) {
      return NextResponse.json({ error: "Valid workspaceId, planKey, and paymentStatus are required." }, { status: 400, headers });
    }

    // Never allow an operator to fabricate verified paid status via admin console
    if (requestedStatus === "active" || requestedGrantSource === "verified_payment") {
      return NextResponse.json(
        {
          error:
            "Manual administrative grants must use paymentStatus 'admin_granted' or 'trialing' — never 'active' / 'verified_payment' without a verified billing provider subscription.",
          code: "PAYMENT_PROOF_REQUIRED",
        },
        { status: 409, headers },
      );
    }

    const accessGrantSource = GRANT_SOURCES.has(requestedGrantSource)
      ? requestedGrantSource
      : requestedStatus === "trialing"
        ? "trial"
        : requestedStatus === "grandfathered" || planKey === "legacy"
          ? "legacy_grandfather"
          : planKey === "reseller"
            ? "reseller_manual"
            : planKey === "free"
              ? "free_default"
              : "admin_grant";

    const trialDays =
      requestedStatus === "trialing" && typeof body.trialDays === "number" && Number.isInteger(body.trialDays)
        ? Math.min(Math.max(body.trialDays, 1), 365)
        : 0;

    let customPolicy: Record<string, number | null> | null = null;
    if (planKey === "custom" && body.customPolicy && typeof body.customPolicy === "object") {
      const cp = body.customPolicy as Record<string, unknown>;
      customPolicy = {
        brandLimit: typeof cp.brandLimit === "number" && Number.isInteger(cp.brandLimit) ? Math.max(1, cp.brandLimit) : null,
        accountLimitPerBrand: typeof cp.accountLimitPerBrand === "number" && Number.isInteger(cp.accountLimitPerBrand) ? Math.max(1, cp.accountLimitPerBrand) : null,
        storageMb: typeof cp.storageMb === "number" && Number.isInteger(cp.storageMb) ? Math.max(100, cp.storageMb) : null,
        publicationLimit: typeof cp.publicationLimit === "number" && Number.isInteger(cp.publicationLimit) ? Math.max(0, cp.publicationLimit) : null,
        aiActionLimit: typeof cp.aiActionLimit === "number" && Number.isInteger(cp.aiActionLimit) ? Math.max(0, cp.aiActionLimit) : null,
      };
    }

    const { data, error } = await guard.admin.rpc("arstar_admin_set_subscription_tx", {
      p_actor_id: guard.session.userId,
      p_actor_role: guard.session.role,
      p_workspace_id: workspaceId,
      p_plan_key: planKey,
      p_payment_status: requestedStatus,
      p_access_grant_source: accessGrantSource,
      p_trial_days: trialDays,
      p_custom_policy: customPolicy,
      p_reason: auditCheck.reason,
      p_ip_hash: ctx.ipHash,
      p_user_agent: ctx.userAgent,
    });

    if (error || !data) {
      const msg = error?.message || "Unable to update workspace subscription.";
      return NextResponse.json({ error: msg }, { status: mapTxRpcStatus(msg), headers });
    }

    return NextResponse.json({ ok: true, subscription: (data as Record<string, unknown>).subscription }, { headers });
  }

  if (action === "resolve_complaint") {
    const complaintId = typeof body.complaintId === "string" ? body.complaintId : "";
    const status = typeof body.status === "string" ? body.status : "";
    if (!UUID_RE.test(complaintId) || !COMPLAINT_STATUSES.has(status)) {
      return NextResponse.json({ error: "Valid complaintId and status are required." }, { status: 400, headers });
    }

    const resolutionNote = typeof body.resolutionNote === "string" && body.resolutionNote.trim()
      ? body.resolutionNote.trim().slice(0, 1000)
      : auditCheck.reason;

    const { data, error } = await guard.admin.rpc("arstar_admin_resolve_complaint_tx", {
      p_actor_id: guard.session.userId,
      p_actor_role: guard.session.role,
      p_complaint_id: complaintId,
      p_status: status,
      p_resolution_note: resolutionNote,
      p_reason: auditCheck.reason,
      p_ip_hash: ctx.ipHash,
      p_user_agent: ctx.userAgent,
    });

    if (error || !data) {
      const msg = error?.message || "Unable to update billing complaint.";
      return NextResponse.json({ error: msg }, { status: mapTxRpcStatus(msg), headers });
    }

    return NextResponse.json({ ok: true, complaint: (data as Record<string, unknown>).complaint }, { headers });
  }

  if (action === "update_storage_research_price") {
    const key = typeof body.key === "string" ? body.key.trim() : "";
    const cents = typeof body.researchMonthlyUsdCents === "number" && Number.isInteger(body.researchMonthlyUsdCents)
      ? body.researchMonthlyUsdCents
      : -1;
    if (!key || cents < 0 || cents > 1_000_000) {
      return NextResponse.json({ error: "Valid research package key and USD cents >= 0 required." }, { status: 400, headers });
    }
    const { data, error } = await guard.admin.rpc("arstar_admin_upsert_storage_research_tx", {
      p_actor_id: guard.session.userId,
      p_actor_role: guard.session.role,
      p_key: key,
      p_research_monthly_usd_cents: cents,
      p_notes: typeof body.notes === "string" ? body.notes.slice(0, 240) : "",
      p_reason: auditCheck.reason,
      p_ip_hash: ctx.ipHash,
      p_user_agent: ctx.userAgent,
    });
    if (error || !data) {
      const msg = error?.message || "Unable to update storage research pricing.";
      return NextResponse.json({ error: msg }, { status: mapTxRpcStatus(msg), headers });
    }
    return NextResponse.json({ ok: true, package: (data as Record<string, unknown>).package }, { headers });
  }

  return NextResponse.json({ error: "Unsupported billing admin action." }, { status: 400, headers });
}
