import { NextResponse } from "next/server";
import { requirePlatformAdmin } from "@/lib/admin/platform-admin";
import { isSupportEmailDeliveryConfigured } from "@/lib/support/support-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };

export async function GET() {
  const guard = await requirePlatformAdmin("view_overview");
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error, code: guard.code }, { status: guard.status, headers });
  }

  const { admin, session } = guard;
  try {
    const [
      ticketsRes,
      upgradesRes,
      complaintsRes,
      restrictionsRes,
      auditsRes,
      workspacesRes,
    ] = await Promise.all([
      admin.from("brandmind_support_requests").select("id, status, priority, csat_rating, created_at").order("created_at", { ascending: false }).limit(200),
      admin.from("brandmind_upgrade_requests").select("id, status, plan_key, request_type, created_at").order("created_at", { ascending: false }).limit(200),
      admin.from("arstar_billing_complaints").select("id, status, category, created_at").order("created_at", { ascending: false }).limit(200),
      admin.from("arstar_workspace_restrictions").select("id, restriction_type, active").eq("active", true),
      admin.from("arstar_admin_audit_logs").select("id, actor_role, action, target_type, target_id, reason, created_at").order("created_at", { ascending: false }).limit(12),
      admin.from("workspaces").select("id", { count: "exact", head: true }),
    ]);

    const tickets = ticketsRes.data ?? [];
    const upgrades = upgradesRes.data ?? [];
    const complaints = complaintsRes.data ?? [];
    const restrictions = restrictionsRes.data ?? [];
    const rated = tickets.filter((t) => typeof t.csat_rating === "number");
    const avgCsat = rated.length
      ? Math.round((rated.reduce((sum, t) => sum + Number(t.csat_rating), 0) / rated.length) * 10) / 10
      : null;

    return NextResponse.json(
      {
        admin: {
          userId: session.userId,
          email: session.email,
          role: session.role,
          source: session.source,
        },
        emailDeliveryConfigured: isSupportEmailDeliveryConfigured(),
        metrics: {
          totalWorkspaces: workspacesRes.count ?? 0,
          openTickets: tickets.filter((t) => ["new", "in_progress", "awaiting_customer"].includes(t.status)).length,
          newTickets: tickets.filter((t) => t.status === "new").length,
          urgentTickets: tickets.filter((t) => t.priority === "urgent" && !["resolved", "closed"].includes(t.status)).length,
          avgCsat,
          csatResponses: rated.length,
          pendingUpgrades: upgrades.filter((u) => u.status === "pending").length,
          openBillingComplaints: complaints.filter((c) => ["open", "investigating"].includes(c.status)).length,
          activeWorkspaceRestrictions: restrictions.length,
        },
        recentAuditLogs: auditsRes.data ?? [],
      },
      { headers },
    );
  } catch {
    return NextResponse.json({ error: "Unable to load admin overview metrics." }, { status: 503, headers });
  }
}
