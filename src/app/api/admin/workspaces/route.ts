import { NextResponse } from "next/server";
import {
  canPerformAdminAction,
  extractAdminRequestContext,
  requirePlatformAdmin,
  validateAuditedAdminMutation,
} from "@/lib/admin/platform-admin";
import { getAdminWorkspaceUsageSummary } from "@/lib/billing/workspace-usage";
import { classifySubscriptionAccess } from "@/lib/billing/workspace-usage-math";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const RESTRICTION_TYPES = new Set(["support_hold", "publishing_paused", "ai_paused", "account_restricted"]);
const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };

export async function GET(request: Request) {
  const guard = await requirePlatformAdmin("view_workspaces");
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error, code: guard.code }, { status: guard.status, headers });
  }

  const q = new URL(request.url).searchParams.get("q")?.trim().toLowerCase().slice(0, 100) || "";

  try {
    const [{ data: workspaces, error: wsErr }, { data: subs }, { data: restrictions }, { data: brands }] = await Promise.all([
      guard.admin
        .from("workspaces")
        .select("id, name, slug, owner_id, is_internal_test, created_at")
        .order("created_at", { ascending: false })
        .limit(80),
      guard.admin
        .from("brandmind_workspace_subscriptions")
        .select("workspace_id, plan_key, payment_status, access_grant_source, provider_subscription_id, payment_verified_at, trial_ends_at, grace_ends_at, updated_at"),
      guard.admin
        .from("arstar_workspace_restrictions")
        .select("id, workspace_id, restriction_type, reason, active, created_at")
        .eq("active", true),
      guard.admin
        .from("brands")
        .select("id, workspace_id, status")
        .neq("status", "archived"),
    ]);

    if (wsErr) throw wsErr;

    const subMap = new Map((subs ?? []).map((s) => [s.workspace_id, s]));
    const restrictionMap = new Map<string, typeof restrictions>();
    for (const r of restrictions ?? []) {
      const list = restrictionMap.get(r.workspace_id) ?? [];
      list.push(r);
      restrictionMap.set(r.workspace_id, list);
    }
    const brandCountMap = new Map<string, number>();
    for (const b of brands ?? []) {
      brandCountMap.set(b.workspace_id, (brandCountMap.get(b.workspace_id) ?? 0) + 1);
    }

    const filtered = (workspaces ?? []).filter((w) => {
      if (!q) return true;
      return [w.id, w.name, w.slug, w.owner_id].some((v) => typeof v === "string" && v.toLowerCase().includes(q));
    });

    const enriched = await Promise.all(
      filtered.slice(0, 25).map(async (w) => {
        const sub = subMap.get(w.id) ?? null;
        const usage = await getAdminWorkspaceUsageSummary(guard.admin, w.id).catch(() => null);
        return {
          ...w,
          activeBrands: brandCountMap.get(w.id) ?? 0,
          subscription: sub
            ? {
                ...sub,
                classification: classifySubscriptionAccess({
                  planKey: sub.plan_key,
                  paymentStatus: sub.payment_status,
                  accessGrantSource: sub.access_grant_source,
                  providerSubscriptionId: sub.provider_subscription_id,
                  paymentVerifiedAt: sub.payment_verified_at,
                  trialEndsAt: sub.trial_ends_at,
                  graceEndsAt: sub.grace_ends_at,
                }),
              }
            : null,
          activeRestrictions: restrictionMap.get(w.id) ?? [],
          usageSummary: usage,
        };
      }),
    );

    return NextResponse.json({ workspaces: enriched }, { headers });
  } catch {
    return NextResponse.json({ error: "Unable to load workspace directory." }, { status: 503, headers });
  }
}

export async function POST(request: Request) {
  const guard = await requirePlatformAdmin("view_workspaces");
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

  if (action === "apply_restriction") {
    const workspaceId = typeof body.workspaceId === "string" ? body.workspaceId : "";
    const restrictionType = typeof body.restrictionType === "string" ? body.restrictionType : "";
    if (!UUID_RE.test(workspaceId) || !RESTRICTION_TYPES.has(restrictionType)) {
      return NextResponse.json({ error: "Valid workspaceId and restrictionType are required." }, { status: 400, headers });
    }

    const neededCapability = restrictionType === "support_hold" ? "manage_support_holds" : "manage_security_restrictions";
    if (!canPerformAdminAction(guard.session.role, neededCapability)) {
      return NextResponse.json(
        { error: `Role ${guard.session.role} cannot apply ${restrictionType}.` },
        { status: 403, headers },
      );
    }

    const { data, error } = await guard.admin.rpc("arstar_admin_manage_restriction_tx", {
      p_actor_id: guard.session.userId,
      p_actor_role: guard.session.role,
      p_action: "apply",
      p_workspace_id: workspaceId,
      p_restriction_type: restrictionType,
      p_restriction_id: null,
      p_reason: auditCheck.reason,
      p_ip_hash: ctx.ipHash,
      p_user_agent: ctx.userAgent,
    });

    if (error || !data) {
      return NextResponse.json({ error: error?.message || "Unable to apply workspace restriction." }, { status: 503, headers });
    }

    return NextResponse.json({ ok: true, restriction: (data as Record<string, unknown>).restriction }, { status: 201, headers });
  }

  if (action === "lift_restriction") {
    const restrictionId = typeof body.restrictionId === "string" ? body.restrictionId : "";
    if (!UUID_RE.test(restrictionId)) {
      return NextResponse.json({ error: "Valid restrictionId is required." }, { status: 400, headers });
    }

    const { data: existing, error: fetchErr } = await guard.admin
      .from("arstar_workspace_restrictions")
      .select("id, restriction_type")
      .eq("id", restrictionId)
      .eq("active", true)
      .maybeSingle();

    if (fetchErr) return NextResponse.json({ error: "Unable to verify restriction." }, { status: 503, headers });
    if (!existing) return NextResponse.json({ error: "Active restriction not found." }, { status: 404, headers });

    const neededCapability = existing.restriction_type === "support_hold" ? "manage_support_holds" : "manage_security_restrictions";
    if (!canPerformAdminAction(guard.session.role, neededCapability)) {
      return NextResponse.json(
        { error: `Role ${guard.session.role} cannot lift ${existing.restriction_type}.` },
        { status: 403, headers },
      );
    }

    const { data, error } = await guard.admin.rpc("arstar_admin_manage_restriction_tx", {
      p_actor_id: guard.session.userId,
      p_actor_role: guard.session.role,
      p_action: "lift",
      p_workspace_id: null,
      p_restriction_type: null,
      p_restriction_id: restrictionId,
      p_reason: auditCheck.reason,
      p_ip_hash: ctx.ipHash,
      p_user_agent: ctx.userAgent,
    });

    if (error || !data) {
      return NextResponse.json({ error: error?.message || "Unable to lift restriction." }, { status: 503, headers });
    }

    return NextResponse.json({ ok: true, restriction: (data as Record<string, unknown>).restriction }, { headers });
  }

  return NextResponse.json({ error: "Unsupported workspace admin action." }, { status: 400, headers });
}
