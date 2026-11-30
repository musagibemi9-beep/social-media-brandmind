import { NextResponse } from "next/server";
import { requirePlatformAdmin } from "@/lib/admin/platform-admin";
import { getSupportEmailDeliveryConfig } from "@/lib/support/support-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };

export async function GET() {
  const guard = await requirePlatformAdmin("view_overview");
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error, code: guard.code }, { status: guard.status, headers });
  }

  const { admin, session } = guard;
  const unavailableMetrics: string[] = [];

  try {
    const [statsRes, auditsRes] = await Promise.all([
      admin.rpc("arstar_admin_overview_stats"),
      admin
        .from("arstar_admin_audit_logs")
        .select("id, actor_role, action, target_type, target_id, reason, created_at")
        .order("created_at", { ascending: false })
        .limit(12),
    ]);

    if (auditsRes.error) {
      unavailableMetrics.push("recentAuditLogs");
    }

    let metrics: {
      totalWorkspaces: number | null;
      realWorkspaces: number | null;
      openTickets: number | null;
      newTickets: number | null;
      urgentTickets: number | null;
      avgCsat: number | null;
      csatResponses: number | null;
      pendingUpgrades: number | null;
      openBillingComplaints: number | null;
      activeWorkspaceRestrictions: number | null;
    } | null = null;

    if (!statsRes.error && statsRes.data && typeof statsRes.data === "object") {
      const s = statsRes.data as Record<string, unknown>;
      metrics = {
        totalWorkspaces: typeof s.totalWorkspaces === "number" ? s.totalWorkspaces : Number(s.totalWorkspaces ?? 0),
        realWorkspaces: typeof s.realWorkspaces === "number" ? s.realWorkspaces : Number(s.realWorkspaces ?? 0),
        openTickets: typeof s.openTickets === "number" ? s.openTickets : Number(s.openTickets ?? 0),
        newTickets: typeof s.newTickets === "number" ? s.newTickets : Number(s.newTickets ?? 0),
        urgentTickets: typeof s.urgentTickets === "number" ? s.urgentTickets : Number(s.urgentTickets ?? 0),
        avgCsat: s.avgCsat === null || s.avgCsat === undefined ? null : Number(s.avgCsat),
        csatResponses: typeof s.csatResponses === "number" ? s.csatResponses : Number(s.csatResponses ?? 0),
        pendingUpgrades: typeof s.pendingUpgrades === "number" ? s.pendingUpgrades : Number(s.pendingUpgrades ?? 0),
        openBillingComplaints: typeof s.openBillingComplaints === "number" ? s.openBillingComplaints : Number(s.openBillingComplaints ?? 0),
        activeWorkspaceRestrictions:
          typeof s.activeWorkspaceRestrictions === "number"
            ? s.activeWorkspaceRestrictions
            : Number(s.activeWorkspaceRestrictions ?? 0),
      };
    } else {
      // Explicit full-table exact count fallback (never capped at 200 rows), tracking any failed query explicitly
      const [
        wsTotalRes,
        wsRealRes,
        openTRes,
        newTRes,
        urgentTRes,
        csatRes,
        pendingUpgRes,
        openCompRes,
        activeRestrRes,
      ] = await Promise.all([
        admin.from("workspaces").select("id", { count: "exact", head: true }),
        admin.from("workspaces").select("id", { count: "exact", head: true }).eq("is_internal_test", false),
        admin.from("brandmind_support_requests").select("id", { count: "exact", head: true }).in("status", ["new", "in_progress", "awaiting_customer"]),
        admin.from("brandmind_support_requests").select("id", { count: "exact", head: true }).eq("status", "new"),
        admin.from("brandmind_support_requests").select("id", { count: "exact", head: true }).eq("priority", "urgent").not("status", "in", "(resolved,closed)"),
        admin.from("brandmind_support_requests").select("csat_rating").not("csat_rating", "is", null).limit(5000),
        admin.from("brandmind_upgrade_requests").select("id", { count: "exact", head: true }).eq("status", "pending"),
        admin.from("arstar_billing_complaints").select("id", { count: "exact", head: true }).in("status", ["open", "investigating"]),
        admin.from("arstar_workspace_restrictions").select("id", { count: "exact", head: true }).eq("active", true),
      ]);

      if (wsTotalRes.error) unavailableMetrics.push("totalWorkspaces");
      if (wsRealRes.error) unavailableMetrics.push("realWorkspaces");
      if (openTRes.error) unavailableMetrics.push("openTickets");
      if (newTRes.error) unavailableMetrics.push("newTickets");
      if (urgentTRes.error) unavailableMetrics.push("urgentTickets");
      if (csatRes.error) unavailableMetrics.push("avgCsat");
      if (pendingUpgRes.error) unavailableMetrics.push("pendingUpgrades");
      if (openCompRes.error) unavailableMetrics.push("openBillingComplaints");
      if (activeRestrRes.error) unavailableMetrics.push("activeWorkspaceRestrictions");

      const rated = !csatRes.error ? (csatRes.data ?? []).filter((r) => typeof r.csat_rating === "number") : [];
      const avgCsat = rated.length
        ? Math.round((rated.reduce((sum, r) => sum + Number(r.csat_rating), 0) / rated.length) * 10) / 10
        : null;

      metrics = {
        totalWorkspaces: wsTotalRes.error ? null : wsTotalRes.count ?? 0,
        realWorkspaces: wsRealRes.error ? null : wsRealRes.count ?? 0,
        openTickets: openTRes.error ? null : openTRes.count ?? 0,
        newTickets: newTRes.error ? null : newTRes.count ?? 0,
        urgentTickets: urgentTRes.error ? null : urgentTRes.count ?? 0,
        avgCsat: csatRes.error ? null : avgCsat,
        csatResponses: csatRes.error ? null : rated.length,
        pendingUpgrades: pendingUpgRes.error ? null : pendingUpgRes.count ?? 0,
        openBillingComplaints: openCompRes.error ? null : openCompRes.count ?? 0,
        activeWorkspaceRestrictions: activeRestrRes.error ? null : activeRestrRes.count ?? 0,
      };
    }

    const emailConfig = getSupportEmailDeliveryConfig();

    return NextResponse.json(
      {
        admin: {
          userId: session.userId,
          email: session.email,
          role: session.role,
          source: session.source,
          bootstrapWarning: session.bootstrapWarning,
        },
        emailDeliveryConfigured: emailConfig.configured,
        emailDeliveryDetail: emailConfig.detail,
        degraded: unavailableMetrics.length > 0,
        unavailableMetrics,
        metrics,
        recentAuditLogs: auditsRes.error ? [] : auditsRes.data ?? [],
      },
      { headers },
    );
  } catch {
    return NextResponse.json(
      { error: "Unable to load admin overview metrics.", code: "OVERVIEW_UNAVAILABLE" },
      { status: 503, headers },
    );
  }
}
