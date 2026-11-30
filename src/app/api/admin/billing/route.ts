import { NextResponse } from "next/server";
import {
  recordAdminAuditLog,
  requirePlatformAdmin,
  validateAuditedAdminMutation,
} from "@/lib/admin/platform-admin";
import { getWorkspaceUsageSummary } from "@/lib/billing/workspace-usage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const UPGRADE_DECISIONS = new Set(["approved", "rejected", "deferred", "test_granted", "expired"]);
const PAYMENT_STATUSES = new Set(["not_configured", "pending", "active", "past_due", "cancelled", "free", "grandfathered", "trialing"]);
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

export async function GET() {
  const guard = await requirePlatformAdmin("view_billing");
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error, code: guard.code }, { status: guard.status, headers });
  }

  try {
    const [upgradesRes, complaintsRes, grantsRes, plansRes] = await Promise.all([
      guard.admin
        .from("brandmind_upgrade_requests")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(100),
      guard.admin
        .from("arstar_billing_complaints")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(100),
      guard.admin
        .from("arstar_extension_grants")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(100),
      guard.admin
        .from("arstar_plans")
        .select("key, name, tagline, brand_limit, account_limit, storage_mb, publication_limit, ai_action_limit, is_public")
        .order("sort_order", { ascending: true }),
    ]);

    return NextResponse.json(
      {
        upgrades: upgradesRes.data ?? [],
        complaints: complaintsRes.data ?? [],
        extensions: grantsRes.data ?? [],
        plans: plansRes.data ?? [],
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
  const now = new Date().toISOString();

  if (action === "review_upgrade") {
    const upgradeId = typeof body.upgradeId === "string" ? body.upgradeId : "";
    const decision = typeof body.decision === "string" ? body.decision : "";
    if (!UUID_RE.test(upgradeId) || !UPGRADE_DECISIONS.has(decision)) {
      return NextResponse.json({ error: "Valid upgradeId and decision are required." }, { status: 400, headers });
    }

    const { data: reqRow, error: reqErr } = await guard.admin
      .from("brandmind_upgrade_requests")
      .select("*")
      .eq("id", upgradeId)
      .maybeSingle();

    if (reqErr) return NextResponse.json({ error: "Unable to verify upgrade request." }, { status: 503, headers });
    if (!reqRow) return NextResponse.json({ error: "Upgrade request not found." }, { status: 404, headers });

    const reviewNote = typeof body.reviewNote === "string" ? body.reviewNote.trim().slice(0, 500) : auditCheck.reason;
    const { data: updated, error: updErr } = await guard.admin
      .from("brandmind_upgrade_requests")
      .update({
        status: decision,
        reviewed_by: guard.session.userId,
        reviewed_at: now,
        review_note: reviewNote,
        updated_at: now,
      })
      .eq("id", upgradeId)
      .select("*")
      .single();

    if (updErr || !updated) {
      return NextResponse.json({ error: "Unable to record upgrade review." }, { status: 503, headers });
    }

    if ((decision === "approved" || decision === "test_granted") && body.applyWorkspacePlan === true) {
      const targetPlan = PLAN_KEYS.has(reqRow.plan_key) ? reqRow.plan_key : "pro";
      const { data: planMeta } = await guard.admin
        .from("arstar_plans")
        .select("account_limit")
        .eq("key", targetPlan)
        .maybeSingle();
      const trialEndsAt =
        decision === "test_granted"
          ? new Date(Date.now() + 14 * 86400_000).toISOString()
          : null;
      await guard.admin.from("brandmind_workspace_subscriptions").upsert(
        {
          workspace_id: reqRow.workspace_id,
          plan_key: targetPlan,
          account_limit: planMeta?.account_limit ?? 999,
          payment_status: decision === "test_granted" ? "trialing" : "active",
          trial_ends_at: trialEndsAt,
          updated_at: now,
        },
        { onConflict: "workspace_id" },
      );
      await guard.admin.from("arstar_grant_audit_log").insert({
        workspace_id: reqRow.workspace_id,
        action: "upgraded",
        actor_id: guard.session.userId,
        details: { decision, planKey: targetPlan, reason: auditCheck.reason, upgradeId },
      });
    }

    await recordAdminAuditLog({
      admin: guard.admin,
      session: guard.session,
      action: `billing.upgrade.${decision}`,
      targetType: "upgrade_request",
      targetId: upgradeId,
      workspaceId: reqRow.workspace_id,
      reason: auditCheck.reason,
      metadata: { planKey: reqRow.plan_key, decision, appliedPlan: body.applyWorkspacePlan === true },
      request,
    });

    return NextResponse.json({ ok: true, upgrade: updated }, { headers });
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

    const expiresAt = new Date(Date.now() + days * 86400_000).toISOString();
    const { data: grant, error: grantErr } = await guard.admin
      .from("arstar_extension_grants")
      .insert({
        workspace_id: workspaceId,
        extension_key: extensionKey,
        units,
        starts_at: now,
        expires_at: expiresAt,
        scope_type: scopeType,
        target_brand_id: scopeType === "brand" ? targetBrandId : null,
        granted_by: guard.session.userId,
        grant_reason: auditCheck.reason,
        audit_note: typeof body.auditNote === "string" ? body.auditNote.slice(0, 300) : null,
      })
      .select("*")
      .single();

    if (grantErr || !grant) {
      return NextResponse.json({ error: grantErr?.message || "Unable to create extension grant." }, { status: 503, headers });
    }

    await guard.admin.from("arstar_grant_audit_log").insert({
      workspace_id: workspaceId,
      grant_id: grant.id,
      action: "granted",
      actor_id: guard.session.userId,
      details: { extensionKey, units, scopeType, targetBrandId, days, reason: auditCheck.reason },
    });

    await recordAdminAuditLog({
      admin: guard.admin,
      session: guard.session,
      action: "billing.extension.granted",
      targetType: "extension_grant",
      targetId: grant.id,
      workspaceId,
      reason: auditCheck.reason,
      metadata: { extensionKey, units, scopeType, targetBrandId, days },
      request,
    });

    const summary = await getWorkspaceUsageSummary(workspaceId).catch(() => null);
    return NextResponse.json({ ok: true, grant, summary }, { status: 201, headers });
  }

  if (action === "revoke_extension") {
    const grantId = typeof body.grantId === "string" ? body.grantId : "";
    if (!UUID_RE.test(grantId)) {
      return NextResponse.json({ error: "Valid grantId is required." }, { status: 400, headers });
    }

    const { data: grant, error: revokeErr } = await guard.admin
      .from("arstar_extension_grants")
      .update({ revoked_at: now, audit_note: auditCheck.reason })
      .eq("id", grantId)
      .is("revoked_at", null)
      .select("*")
      .maybeSingle();

    if (revokeErr) return NextResponse.json({ error: "Unable to revoke extension grant." }, { status: 503, headers });
    if (!grant) return NextResponse.json({ error: "Active extension grant not found." }, { status: 404, headers });

    await guard.admin.from("arstar_grant_audit_log").insert({
      workspace_id: grant.workspace_id,
      grant_id: grant.id,
      action: "revoked",
      actor_id: guard.session.userId,
      details: { reason: auditCheck.reason },
    });

    await recordAdminAuditLog({
      admin: guard.admin,
      session: guard.session,
      action: "billing.extension.revoked",
      targetType: "extension_grant",
      targetId: grant.id,
      workspaceId: grant.workspace_id,
      reason: auditCheck.reason,
      metadata: { extensionKey: grant.extension_key, units: grant.units },
      request,
    });

    return NextResponse.json({ ok: true, grant }, { headers });
  }

  if (action === "set_subscription") {
    const workspaceId = typeof body.workspaceId === "string" ? body.workspaceId : "";
    const planKey = typeof body.planKey === "string" ? body.planKey : "";
    const paymentStatus = typeof body.paymentStatus === "string" ? body.paymentStatus : "";
    if (!UUID_RE.test(workspaceId) || !PLAN_KEYS.has(planKey) || !PAYMENT_STATUSES.has(paymentStatus)) {
      return NextResponse.json({ error: "Valid workspaceId, planKey, and paymentStatus are required." }, { status: 400, headers });
    }

    const { data: planMeta } = await guard.admin
      .from("arstar_plans")
      .select("account_limit")
      .eq("key", planKey)
      .maybeSingle();

    const trialEndsAt =
      paymentStatus === "trialing" && typeof body.trialDays === "number" && body.trialDays > 0
        ? new Date(Date.now() + Math.min(body.trialDays, 365) * 86400_000).toISOString()
        : null;

    const { data: sub, error: subErr } = await guard.admin
      .from("brandmind_workspace_subscriptions")
      .upsert(
        {
          workspace_id: workspaceId,
          plan_key: planKey,
          account_limit: planMeta?.account_limit ?? 999,
          payment_status: paymentStatus,
          trial_ends_at: trialEndsAt,
          updated_at: now,
        },
        { onConflict: "workspace_id" },
      )
      .select("*")
      .single();

    if (subErr || !sub) {
      return NextResponse.json({ error: subErr?.message || "Unable to update workspace subscription." }, { status: 503, headers });
    }

    if (planKey === "custom" && body.customPolicy && typeof body.customPolicy === "object") {
      const cp = body.customPolicy as Record<string, unknown>;
      const brandLimit = typeof cp.brandLimit === "number" && Number.isInteger(cp.brandLimit) ? Math.max(1, cp.brandLimit) : null;
      const accountLimitPerBrand = typeof cp.accountLimitPerBrand === "number" && Number.isInteger(cp.accountLimitPerBrand) ? Math.max(1, cp.accountLimitPerBrand) : null;
      const storageMb = typeof cp.storageMb === "number" && Number.isInteger(cp.storageMb) ? Math.max(100, cp.storageMb) : null;
      const publicationLimit = typeof cp.publicationLimit === "number" && Number.isInteger(cp.publicationLimit) ? Math.max(0, cp.publicationLimit) : null;
      const aiActionLimit = typeof cp.aiActionLimit === "number" && Number.isInteger(cp.aiActionLimit) ? Math.max(0, cp.aiActionLimit) : null;

      const { error: cpErr } = await guard.admin.from("arstar_workspace_custom_policies").upsert(
        {
          workspace_id: workspaceId,
          brand_limit: brandLimit,
          account_limit_per_brand: accountLimitPerBrand,
          storage_mb: storageMb,
          publication_limit: publicationLimit,
          ai_action_limit: aiActionLimit,
          approved_by: guard.session.userId,
          notes: auditCheck.reason,
          updated_at: now,
        },
        { onConflict: "workspace_id" },
      );
      if (cpErr) {
        return NextResponse.json({ error: cpErr.message || "Unable to save custom workspace policy." }, { status: 400, headers });
      }
    }

    await guard.admin.from("arstar_grant_audit_log").insert({
      workspace_id: workspaceId,
      action: "policy_updated",
      actor_id: guard.session.userId,
      details: { planKey, paymentStatus, trialEndsAt, reason: auditCheck.reason },
    });

    await recordAdminAuditLog({
      admin: guard.admin,
      session: guard.session,
      action: "billing.subscription.updated",
      targetType: "workspace_subscription",
      targetId: workspaceId,
      workspaceId,
      reason: auditCheck.reason,
      metadata: { planKey, paymentStatus, trialEndsAt },
      request,
    });

    return NextResponse.json({ ok: true, subscription: sub }, { headers });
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

    const { data: complaint, error: cErr } = await guard.admin
      .from("arstar_billing_complaints")
      .update({
        status,
        resolved_by: guard.session.userId,
        resolution_note: resolutionNote,
        resolved_at: status === "resolved" || status === "dismissed" ? now : null,
      })
      .eq("id", complaintId)
      .select("*")
      .maybeSingle();

    if (cErr) return NextResponse.json({ error: "Unable to update complaint." }, { status: 503, headers });
    if (!complaint) return NextResponse.json({ error: "Billing complaint not found." }, { status: 404, headers });

    await recordAdminAuditLog({
      admin: guard.admin,
      session: guard.session,
      action: `billing.complaint.${status}`,
      targetType: "billing_complaint",
      targetId: complaintId,
      workspaceId: complaint.workspace_id ?? null,
      reason: auditCheck.reason,
      metadata: { category: complaint.category, status },
      request,
    });

    return NextResponse.json({ ok: true, complaint }, { headers });
  }

  return NextResponse.json({ error: "Unsupported billing admin action." }, { status: 400, headers });
}
