import { NextResponse } from "next/server";
import {
  extractAdminRequestContext,
  isPlatformAdminRole,
  requirePlatformAdmin,
  validateAuditedAdminMutation,
} from "@/lib/admin/platform-admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };

export async function GET() {
  const guard = await requirePlatformAdmin("view_admins");
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error, code: guard.code }, { status: guard.status, headers });
  }

  try {
    const { data: admins, error } = await guard.admin
      .from("arstar_platform_admins")
      .select("user_id, role, status, require_mfa, granted_by, reason, created_at, updated_at, revoked_at")
      .order("created_at", { ascending: false });

    if (error) throw error;
    const ids = (admins ?? []).map((a) => a.user_id);
    const { data: profiles } = ids.length
      ? await guard.admin.from("profiles").select("id, email, display_name").in("id", ids)
      : { data: [] };
    const profileMap = new Map((profiles ?? []).map((p) => [p.id, p]));

    return NextResponse.json(
      {
        admins: (admins ?? []).map((a) => ({
          ...a,
          email: profileMap.get(a.user_id)?.email ?? null,
          displayName: profileMap.get(a.user_id)?.display_name ?? null,
        })),
      },
      { headers },
    );
  } catch {
    return NextResponse.json({ error: "Unable to load platform admin directory." }, { status: 503, headers });
  }
}

export async function POST(request: Request) {
  const guard = await requirePlatformAdmin("manage_admins");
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

  let targetUserId = typeof body.userId === "string" && UUID_RE.test(body.userId.trim()) ? body.userId.trim() : "";
  if (!targetUserId && typeof body.email === "string" && body.email.trim()) {
    const { data: profile } = await guard.admin
      .from("profiles")
      .select("id")
      .eq("email", body.email.trim().toLowerCase())
      .maybeSingle();
    if (profile?.id) targetUserId = profile.id;
  }

  if (!targetUserId) {
    return NextResponse.json({ error: "Provide a valid userId or existing registered user email." }, { status: 400, headers });
  }

  const action = body.action === "revoke" ? "revoke" : "grant";
  const ctx = extractAdminRequestContext(request);

  if (action === "revoke") {
    if (targetUserId === guard.session.userId) {
      return NextResponse.json({ error: "You cannot revoke your own platform administrator privileges." }, { status: 409, headers });
    }
    const { data, error } = await guard.admin.rpc("arstar_admin_set_platform_admin_tx", {
      p_actor_id: guard.session.userId,
      p_actor_role: guard.session.role,
      p_action: "revoke",
      p_target_user_id: targetUserId,
      p_role: null,
      p_reason: auditCheck.reason,
      p_ip_hash: ctx.ipHash,
      p_user_agent: ctx.userAgent,
    });
    if (error || !data) {
      const msg = error?.message || "Unable to revoke platform administrator.";
      return NextResponse.json(
        { error: msg },
        { status: /NOT_FOUND/i.test(msg) ? 404 : /SELF_REVOCATION/i.test(msg) ? 409 : 503, headers },
      );
    }
    return NextResponse.json({ ok: true, admin: (data as Record<string, unknown>).admin }, { headers });
  }

  const role = body.role;
  if (!isPlatformAdminRole(role)) {
    return NextResponse.json({ error: "Invalid platform admin role." }, { status: 400, headers });
  }

  const { data, error } = await guard.admin.rpc("arstar_admin_set_platform_admin_tx", {
    p_actor_id: guard.session.userId,
    p_actor_role: guard.session.role,
    p_action: "grant",
    p_target_user_id: targetUserId,
    p_role: role,
    p_reason: auditCheck.reason,
    p_ip_hash: ctx.ipHash,
    p_user_agent: ctx.userAgent,
  });

  if (error || !data) {
    return NextResponse.json({ error: error?.message || "Unable to assign platform admin role." }, { status: 503, headers });
  }

  return NextResponse.json({ ok: true, admin: (data as Record<string, unknown>).admin }, { status: 201, headers });
}
