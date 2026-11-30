"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import AppIcon from "@/components/app-icon";

type Tab = "overview" | "support" | "billing" | "workspaces" | "audit";

type OverviewData = {
  admin: { userId: string; email: string | null; role: string; source: string };
  emailDeliveryConfigured: boolean;
  metrics: {
    totalWorkspaces: number;
    openTickets: number;
    newTickets: number;
    urgentTickets: number;
    avgCsat: number | null;
    csatResponses: number;
    pendingUpgrades: number;
    openBillingComplaints: number;
    activeWorkspaceRestrictions: number;
  };
  recentAuditLogs: Array<{
    id: string;
    actor_role: string;
    action: string;
    target_type: string;
    target_id: string | null;
    reason: string;
    created_at: string;
  }>;
};

type TicketItem = {
  id: string;
  ticket_number: string | null;
  contact_email: string | null;
  workspace_id: string | null;
  category: string;
  subject: string | null;
  priority: string;
  status: string;
  plan_tier_snapshot: string | null;
  csat_rating: number | null;
  message: string;
  created_at: string;
};

type UpgradeItem = {
  id: string;
  workspace_id: string;
  user_id: string;
  plan_key: string;
  status: string;
  request_type: string;
  requested_units: number | null;
  notes: string | null;
  review_note: string | null;
  created_at: string;
};

type ComplaintItem = {
  id: string;
  workspace_id: string | null;
  category: string;
  summary: string;
  status: string;
  resolution_note: string | null;
  created_at: string;
};

type GrantItem = {
  id: string;
  workspace_id: string;
  extension_key: string;
  units: number;
  scope_type: string;
  expires_at: string;
  revoked_at: string | null;
  grant_reason: string | null;
};

type WorkspaceItem = {
  id: string;
  name: string;
  slug: string;
  activeBrands: number;
  subscription: { plan_key: string; payment_status: string } | null;
  activeRestrictions: Array<{ id: string; restriction_type: string; reason: string; created_at: string }>;
};

type AuditItem = {
  id: string;
  actor_role: string;
  action: string;
  target_type: string;
  target_id: string | null;
  workspace_id: string | null;
  reason: string;
  created_at: string;
};

type AdminUserItem = {
  user_id: string;
  email: string | null;
  displayName: string | null;
  role: string;
  status: string;
  require_mfa: boolean;
  reason: string | null;
};

export default function AdminConsole({
  initialRole,
  initialEmail,
}: {
  initialRole: string;
  initialEmail: string | null;
}) {
  const [tab, setTab] = useState<Tab>("overview");
  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [tickets, setTickets] = useState<TicketItem[]>([]);
  const [ticketStatusFilter, setTicketStatusFilter] = useState("all");
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);
  const [selectedTicketDetail, setSelectedTicketDetail] = useState<{
    ticket: TicketItem & { resolution_summary: string | null; escalated_to: string | null };
    messages: Array<{ id: string; author_type: string; is_internal_note: boolean; body: string; delivery_status: string; created_at: string }>;
  } | null>(null);
  const [replyBody, setReplyBody] = useState("");
  const [isInternalNote, setIsInternalNote] = useState(false);
  const [nextTicketStatus, setNextTicketStatus] = useState("in_progress");
  const [nextTicketPriority, setNextTicketPriority] = useState("normal");
  const [ticketReason, setTicketReason] = useState("");

  const [upgrades, setUpgrades] = useState<UpgradeItem[]>([]);
  const [complaints, setComplaints] = useState<ComplaintItem[]>([]);
  const [extensions, setExtensions] = useState<GrantItem[]>([]);
  const [grantWorkspaceId, setGrantWorkspaceId] = useState("");
  const [grantKey, setGrantKey] = useState("publications");
  const [grantUnits, setGrantUnits] = useState("50");
  const [grantDays, setGrantDays] = useState("30");
  const [billingReason, setBillingReason] = useState("");

  const [workspaces, setWorkspaces] = useState<WorkspaceItem[]>([]);
  const [wsSearch, setWsSearch] = useState("");
  const [restrictType, setRestrictType] = useState("support_hold");
  const [wsReason, setWsReason] = useState("");

  const [auditLogs, setAuditLogs] = useState<AuditItem[]>([]);
  const [admins, setAdmins] = useState<AdminUserItem[]>([]);
  const [newAdminEmail, setNewAdminEmail] = useState("");
  const [newAdminRole, setNewAdminRole] = useState("support_agent");
  const [adminReason, setAdminReason] = useState("");

  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  const loadOverview = useCallback(async () => {
    const res = await fetch("/api/admin/overview", { cache: "no-store" });
    if (res.ok) setOverview((await res.json()) as OverviewData);
  }, []);

  const loadTickets = useCallback(async () => {
    const res = await fetch(`/api/admin/support?status=${encodeURIComponent(ticketStatusFilter)}`, { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      setTickets(Array.isArray(data.tickets) ? data.tickets : []);
    }
  }, [ticketStatusFilter]);

  const loadTicketDetail = useCallback(async (id: string) => {
    setSelectedTicketId(id);
    const res = await fetch(`/api/admin/support/${encodeURIComponent(id)}`, { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      setSelectedTicketDetail(data);
      setNextTicketStatus(data.ticket.status);
      setNextTicketPriority(data.ticket.priority);
    }
  }, []);

  const loadBilling = useCallback(async () => {
    const res = await fetch("/api/admin/billing", { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      setUpgrades(data.upgrades ?? []);
      setComplaints(data.complaints ?? []);
      setExtensions(data.extensions ?? []);
    }
  }, []);

  const loadWorkspaces = useCallback(async () => {
    const res = await fetch(`/api/admin/workspaces?q=${encodeURIComponent(wsSearch)}`, { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      setWorkspaces(data.workspaces ?? []);
      if (!grantWorkspaceId && data.workspaces?.[0]?.id) {
        setGrantWorkspaceId(data.workspaces[0].id);
      }
    }
  }, [wsSearch, grantWorkspaceId]);

  const loadAuditAndAdmins = useCallback(async () => {
    const [logsRes, adminsRes] = await Promise.all([
      fetch("/api/admin/audit-logs", { cache: "no-store" }),
      fetch("/api/admin/admins", { cache: "no-store" }),
    ]);
    if (logsRes.ok) {
      const d = await logsRes.json();
      setAuditLogs(d.logs ?? []);
    }
    if (adminsRes.ok) {
      const d = await adminsRes.json();
      setAdmins(d.admins ?? []);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    void fetch("/api/admin/overview", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data) setOverview(data as OverviewData);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    if (tab === "support") {
      void fetch(`/api/admin/support?status=${encodeURIComponent(ticketStatusFilter)}`, { cache: "no-store" })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (!cancelled && data) setTickets(Array.isArray(data.tickets) ? data.tickets : []);
        });
    } else if (tab === "billing") {
      void fetch("/api/admin/billing", { cache: "no-store" })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (!cancelled && data) {
            setUpgrades(data.upgrades ?? []);
            setComplaints(data.complaints ?? []);
            setExtensions(data.extensions ?? []);
          }
        });
    } else if (tab === "workspaces") {
      void fetch(`/api/admin/workspaces?q=${encodeURIComponent(wsSearch)}`, { cache: "no-store" })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (!cancelled && data) {
            setWorkspaces(data.workspaces ?? []);
            if (data.workspaces?.[0]?.id) {
              setGrantWorkspaceId((prev) => prev || data.workspaces[0].id);
            }
          }
        });
    } else if (tab === "audit") {
      void Promise.all([
        fetch("/api/admin/audit-logs", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)),
        fetch("/api/admin/admins", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)),
      ]).then(([logsData, adminsData]) => {
        if (cancelled) return;
        if (logsData) setAuditLogs(logsData.logs ?? []);
        if (adminsData) setAdmins(adminsData.admins ?? []);
      });
    }
    return () => {
      cancelled = true;
    };
  }, [tab, ticketStatusFilter, wsSearch]);

  async function runTicketUpdate(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedTicketId || busy) return;
    setBusy(true);
    setErrorMsg("");
    setNotice("");
    try {
      const res = await fetch(`/api/admin/support/${encodeURIComponent(selectedTicketId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: nextTicketStatus,
          priority: nextTicketPriority,
          reason: ticketReason || "Updated ticket state in Admin Console",
          confirmed: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Update failed.");
      setNotice("Ticket status updated and audited.");
      setTicketReason("");
      await Promise.all([loadTicketDetail(selectedTicketId), loadTickets(), loadOverview()]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Update failed.");
    } finally {
      setBusy(false);
    }
  }

  async function runTicketReply(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedTicketId || busy || replyBody.trim().length < 2) return;
    setBusy(true);
    setErrorMsg("");
    setNotice("");
    try {
      const res = await fetch(`/api/admin/support/${encodeURIComponent(selectedTicketId)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          body: replyBody,
          isInternalNote,
          reason: ticketReason || (isInternalNote ? "Added internal investigation note" : "Sent support response"),
          confirmed: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Reply failed.");
      setReplyBody("");
      setNotice(
        isInternalNote
          ? "Internal note recorded."
          : data.emailDeliveryConfigured
            ? "Reply recorded in Support Centre."
            : "Reply saved in Support Centre (email awaiting SMTP).",
      );
      await Promise.all([loadTicketDetail(selectedTicketId), loadTickets(), loadOverview()]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Reply failed.");
    } finally {
      setBusy(false);
    }
  }

  async function reviewUpgrade(upgradeId: string, decision: string, applyWorkspacePlan: boolean) {
    if (busy) return;
    const reason = billingReason.trim() || `Admin ${decision} upgrade request`;
    setBusy(true);
    setErrorMsg("");
    setNotice("");
    try {
      const res = await fetch("/api/admin/billing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "review_upgrade", upgradeId, decision, applyWorkspacePlan, reason, confirmed: true }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Action failed.");
      setNotice(`Upgrade marked ${decision}.`);
      setBillingReason("");
      await Promise.all([loadBilling(), loadOverview()]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Action failed.");
    } finally {
      setBusy(false);
    }
  }

  async function grantExtension(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setErrorMsg("");
    setNotice("");
    try {
      const res = await fetch("/api/admin/billing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "grant_extension",
          workspaceId: grantWorkspaceId,
          extensionKey: grantKey,
          units: Number(grantUnits) || 1,
          days: Number(grantDays) || 30,
          scopeType: "workspace",
          reason: billingReason.trim() || "Manual admin extension grant",
          confirmed: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Grant failed.");
      setNotice("Extension grant created and logged.");
      setBillingReason("");
      await Promise.all([loadBilling(), loadOverview()]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Grant failed.");
    } finally {
      setBusy(false);
    }
  }

  async function revokeGrant(grantId: string) {
    if (busy) return;
    setBusy(true);
    setErrorMsg("");
    try {
      const res = await fetch("/api/admin/billing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "revoke_extension",
          grantId,
          reason: billingReason.trim() || "Revoked by billing admin",
          confirmed: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Revoke failed.");
      setNotice("Extension grant revoked.");
      await loadBilling();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Revoke failed.");
    } finally {
      setBusy(false);
    }
  }

  async function resolveComplaint(complaintId: string, status: string) {
    if (busy) return;
    setBusy(true);
    setErrorMsg("");
    try {
      const res = await fetch("/api/admin/billing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "resolve_complaint",
          complaintId,
          status,
          reason: billingReason.trim() || `Marked ${status} by admin`,
          confirmed: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Update failed.");
      setNotice(`Complaint updated to ${status}.`);
      await Promise.all([loadBilling(), loadOverview()]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Update failed.");
    } finally {
      setBusy(false);
    }
  }

  async function toggleRestriction(action: "apply_restriction" | "lift_restriction", payload: Record<string, unknown>) {
    if (busy) return;
    setBusy(true);
    setErrorMsg("");
    setNotice("");
    try {
      const res = await fetch("/api/admin/workspaces", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          ...payload,
          reason: wsReason.trim() || "Workspace restriction update",
          confirmed: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Restriction update failed.");
      setNotice(action === "apply_restriction" ? "Workspace restriction active." : "Workspace restriction lifted.");
      setWsReason("");
      await Promise.all([loadWorkspaces(), loadOverview()]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Restriction update failed.");
    } finally {
      setBusy(false);
    }
  }

  async function assignAdmin(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setErrorMsg("");
    setNotice("");
    try {
      const res = await fetch("/api/admin/admins", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "grant",
          email: newAdminEmail.trim(),
          role: newAdminRole,
          reason: adminReason.trim() || "Platform admin role granted",
          confirmed: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Role assignment failed.");
      setNotice("Platform admin access updated.");
      setNewAdminEmail("");
      setAdminReason("");
      await loadAuditAndAdmins();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Role assignment failed.");
    } finally {
      setBusy(false);
    }
  }

  const tabs: Array<{ id: Tab; label: string; icon: string }> = [
    { id: "overview", label: "Overview", icon: "layout-grid" },
    { id: "support", label: "Support inbox", icon: "help-circle" },
    { id: "billing", label: "Billing & grants", icon: "trending-up" },
    { id: "workspaces", label: "Workspaces", icon: "briefcase" },
    { id: "audit", label: "Admins & audit", icon: "shield" },
  ];

  return (
    <main className="min-h-screen bg-[#f4f6fa] px-4 py-6 text-slate-900 sm:px-8">
      <div className="mx-auto max-w-6xl space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[#0F52BA]">ARSTARCOM Operations</p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight">Platform Admin Console</h1>
            <p className="mt-1 text-xs text-slate-600">
              Signed in as {initialEmail || "Operator"} · Role: <strong>{initialRole}</strong>
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              href="/dashboard"
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800"
            >
              <AppIcon name="arrow-left" size={14} /> Workspace home
            </Link>
            <Link
              href="/support"
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[#0F52BA] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F52BA]"
            >
              <AppIcon name="help-circle" size={14} /> Support portal
            </Link>
          </div>
        </header>

        <nav className="flex flex-wrap gap-2" aria-label="Admin sections">
          {tabs.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg border px-3.5 py-1.5 text-xs font-semibold ${
                tab === item.id
                  ? "border-[#1B3764] bg-[#1B3764] text-white"
                  : "border-slate-300 bg-white text-slate-800"
              }`}
            >
              <AppIcon name={item.icon} size={14} /> {item.label}
            </button>
          ))}
        </nav>

        {errorMsg && (
          <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900">
            {errorMsg}
          </p>
        )}
        {notice && (
          <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
            {notice}
          </p>
        )}

        {tab === "overview" && (
          <section className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[
                { label: "Open support tickets", value: overview?.metrics.openTickets ?? 0, sub: `${overview?.metrics.newTickets ?? 0} new · ${overview?.metrics.urgentTickets ?? 0} urgent` },
                { label: "Pending upgrades", value: overview?.metrics.pendingUpgrades ?? 0, sub: `${overview?.metrics.openBillingComplaints ?? 0} billing inquiries` },
                { label: "Active holds", value: overview?.metrics.activeWorkspaceRestrictions ?? 0, sub: `${overview?.metrics.totalWorkspaces ?? 0} total workspaces` },
                { label: "Support CSAT", value: overview?.metrics.avgCsat ?? "—", sub: `${overview?.metrics.csatResponses ?? 0} rated tickets` },
              ].map((kpi) => (
                <article key={kpi.label} className="rounded-xl border border-slate-200 bg-white p-4">
                  <p className="text-xs font-semibold text-slate-500">{kpi.label}</p>
                  <strong className="mt-1 block text-2xl font-bold text-[#1B3764]">{kpi.value}</strong>
                  <small className="text-xs text-slate-600">{kpi.sub}</small>
                </article>
              ))}
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4 text-xs text-slate-700">
              <strong>Support delivery status:</strong>{" "}
              {overview?.emailDeliveryConfigured
                ? "Email provider configured alongside in-app Support Centre."
                : "No outbound SMTP/Resend key set — replies deliver in-app inside Support Centre."}
            </div>

            <article className="rounded-2xl border border-slate-200 bg-white p-5">
              <h2 className="text-base font-bold">Recent immutable admin actions</h2>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full min-w-[540px] text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-2 pr-3">Action</th>
                      <th className="py-2 pr-3">Role</th>
                      <th className="py-2 pr-3">Reason</th>
                      <th className="py-2">Time</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(overview?.recentAuditLogs ?? []).length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-4 text-slate-500">No admin mutations recorded yet.</td>
                      </tr>
                    ) : (
                      overview?.recentAuditLogs.map((log) => (
                        <tr key={log.id} className="border-b border-slate-100">
                          <td className="py-2 pr-3 font-mono font-semibold">{log.action}</td>
                          <td className="py-2 pr-3">{log.actor_role}</td>
                          <td className="py-2 pr-3">{log.reason}</td>
                          <td className="py-2 text-slate-500">{new Date(log.created_at).toLocaleString("en-GB", { timeZone: "Africa/Kampala" })}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </article>
          </section>
        )}

        {tab === "support" && (
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Filter ticket status"
                  value={ticketStatusFilter}
                  onChange={(e) => setTicketStatusFilter(e.target.value)}
                  className="min-h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium"
                >
                  <option value="all">All statuses</option>
                  <option value="new">New</option>
                  <option value="in_progress">In progress</option>
                  <option value="awaiting_customer">Awaiting customer</option>
                  <option value="resolved">Resolved</option>
                  <option value="closed">Closed</option>
                </select>
                <button
                  type="button"
                  onClick={() => void loadTickets()}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-300 px-3 text-xs font-semibold"
                >
                  <AppIcon name="refresh-cw" size={13} /> Refresh
                </button>
              </div>
              <small className="text-xs text-slate-500">{tickets.length} tickets shown</small>
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
              <div className="space-y-2">
                {tickets.map((t) => (
                  <article key={t.id} className="rounded-xl border border-slate-200 bg-white p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span className="font-mono text-xs font-bold text-[#0F52BA]">
                          {t.ticket_number || t.id.slice(0, 8)}
                        </span>
                        <span className="ml-2 text-xs text-slate-500">{t.status} · {t.priority}</span>
                        <h3 className="mt-1 truncate text-sm font-bold">{t.subject || t.category}</h3>
                        <p className="text-xs text-slate-600">{t.contact_email || "No email"} · {t.plan_tier_snapshot || "unknown tier"}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void loadTicketDetail(t.id)}
                        className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-[#0F52BA] px-3 text-xs font-semibold text-[#0F52BA]"
                      >
                        <AppIcon name="arrow-right" size={13} /> Inspect
                      </button>
                    </div>
                  </article>
                ))}
                {tickets.length === 0 && (
                  <p className="rounded-xl border border-slate-200 bg-white p-5 text-sm text-slate-500">
                    No support tickets match the current filter.
                  </p>
                )}
              </div>

              {selectedTicketDetail && (
                <article className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
                  <div>
                    <h3 className="text-base font-bold">
                      {selectedTicketDetail.ticket.ticket_number} · {selectedTicketDetail.ticket.subject || "Ticket"}
                    </h3>
                    <p className="text-xs text-slate-600">{selectedTicketDetail.ticket.contact_email}</p>
                  </div>

                  <form onSubmit={runTicketUpdate} className="grid gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={nextTicketStatus}
                        onChange={(e) => setNextTicketStatus(e.target.value)}
                        className="min-h-9 rounded border border-slate-300 bg-white px-2"
                      >
                        <option value="new">New</option>
                        <option value="in_progress">In progress</option>
                        <option value="awaiting_customer">Awaiting customer</option>
                        <option value="resolved">Resolved</option>
                        <option value="closed">Closed</option>
                      </select>
                      <select
                        value={nextTicketPriority}
                        onChange={(e) => setNextTicketPriority(e.target.value)}
                        className="min-h-9 rounded border border-slate-300 bg-white px-2"
                      >
                        <option value="low">Low</option>
                        <option value="normal">Normal</option>
                        <option value="high">High</option>
                        <option value="urgent">Urgent</option>
                      </select>
                    </div>
                    <input
                      type="text"
                      value={ticketReason}
                      onChange={(e) => setTicketReason(e.target.value)}
                      placeholder="Audit reason (required for changes)"
                      className="min-h-9 rounded border border-slate-300 bg-white px-2.5"
                    />
                    <button
                      type="submit"
                      disabled={busy}
                      className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg bg-[#1B3764] px-3 text-xs font-semibold text-white"
                    >
                      <AppIcon name="check" size={13} /> Update status
                    </button>
                  </form>

                  <div className="max-h-72 space-y-2 overflow-y-auto">
                    {selectedTicketDetail.messages.map((m) => (
                      <div
                        key={m.id}
                        className={`rounded-lg border p-2.5 text-xs ${
                          m.is_internal_note
                            ? "border-amber-300 bg-amber-50"
                            : m.author_type === "admin"
                              ? "border-blue-200 bg-blue-50"
                              : "border-slate-200 bg-white"
                        }`}
                      >
                        <strong className="uppercase">{m.is_internal_note ? "Internal note" : m.author_type}</strong>
                        <p className="mt-1 whitespace-pre-wrap text-slate-900">{m.body}</p>
                      </div>
                    ))}
                  </div>

                  <form onSubmit={runTicketReply} className="space-y-2">
                    <textarea
                      value={replyBody}
                      onChange={(e) => setReplyBody(e.target.value)}
                      rows={3}
                      placeholder="Write a customer reply or internal investigation note..."
                      className="w-full rounded-lg border border-slate-300 p-2.5 text-sm"
                    />
                    <label className="flex items-center gap-2 text-xs">
                      <input
                        type="checkbox"
                        checked={isInternalNote}
                        onChange={(e) => setIsInternalNote(e.target.checked)}
                      />
                      Internal staff note (hidden from customer)
                    </label>
                    <button
                      type="submit"
                      disabled={busy || replyBody.trim().length < 2}
                      className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-[#0F52BA] px-4 text-xs font-semibold text-white disabled:opacity-50"
                    >
                      <AppIcon name="send" size={13} /> {isInternalNote ? "Save note" : "Send reply"}
                    </button>
                  </form>
                </article>
              )}
            </div>
          </section>
        )}

        {tab === "billing" && (
          <section className="space-y-6">
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <label className="block text-xs font-semibold text-slate-700">
                Required audit reason for billing changes
                <input
                  type="text"
                  value={billingReason}
                  onChange={(e) => setBillingReason(e.target.value)}
                  placeholder="e.g. Approved 14-day Pro test entitlement after support review"
                  className="mt-1 min-h-9 w-full rounded-lg border border-slate-300 px-3 text-sm"
                />
              </label>
            </div>

            <article className="rounded-2xl border border-slate-200 bg-white p-5">
              <h2 className="text-base font-bold">Upgrade &amp; plan review queue</h2>
              <div className="mt-3 space-y-2">
                {upgrades.map((u) => (
                  <div key={u.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-3 text-xs">
                    <div>
                      <strong className="text-sm uppercase">{u.plan_key}</strong>
                      <span className="ml-2 rounded bg-slate-100 px-2 py-0.5 font-semibold">{u.status}</span>
                      <p className="mt-1 font-mono text-slate-500">Workspace: {u.workspace_id}</p>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void reviewUpgrade(u.id, "approved", true)}
                        className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-[#187348] px-3 font-semibold text-white"
                      >
                        <AppIcon name="check" size={13} /> Approve plan
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void reviewUpgrade(u.id, "test_granted", true)}
                        className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-[#0F52BA] px-3 font-semibold text-white"
                      >
                        <AppIcon name="sparkles" size={13} /> Grant 14d trial
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void reviewUpgrade(u.id, "rejected", false)}
                        className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-rose-300 px-3 font-semibold text-rose-800"
                      >
                        <AppIcon name="x" size={13} /> Reject
                      </button>
                    </div>
                  </div>
                ))}
                {upgrades.length === 0 && <p className="text-xs text-slate-500">No pending upgrade requests.</p>}
              </div>
            </article>

            <article className="rounded-2xl border border-slate-200 bg-white p-5">
              <h2 className="text-base font-bold">Grant capacity extension</h2>
              <form onSubmit={grantExtension} className="mt-3 grid gap-3 sm:grid-cols-4">
                <input
                  type="text"
                  required
                  value={grantWorkspaceId}
                  onChange={(e) => setGrantWorkspaceId(e.target.value)}
                  placeholder="Workspace UUID"
                  className="min-h-9 rounded-lg border border-slate-300 px-3 text-xs sm:col-span-2"
                />
                <select
                  value={grantKey}
                  onChange={(e) => setGrantKey(e.target.value)}
                  className="min-h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs"
                >
                  <option value="publications">Additional publications</option>
                  <option value="aiActions">Additional AI actions</option>
                  <option value="storageMB">Storage MiB</option>
                  <option value="brands">Additional brands</option>
                  <option value="socialAccounts">Additional social accounts</option>
                  <option value="campaigns">Campaigns</option>
                </select>
                <div className="flex gap-2">
                  <input
                    type="number"
                    min={1}
                    value={grantUnits}
                    onChange={(e) => setGrantUnits(e.target.value)}
                    aria-label="Units"
                    className="min-h-9 w-20 rounded-lg border border-slate-300 px-2 text-xs"
                  />
                  <input
                    type="number"
                    min={1}
                    max={365}
                    value={grantDays}
                    onChange={(e) => setGrantDays(e.target.value)}
                    aria-label="Days"
                    className="min-h-9 w-20 rounded-lg border border-slate-300 px-2 text-xs"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-[#1B3764] px-4 text-xs font-semibold text-white"
                >
                  <AppIcon name="plus" size={13} /> Grant capacity
                </button>
              </form>

              <div className="mt-4 space-y-2">
                {extensions.slice(0, 10).map((g) => (
                  <div key={g.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs">
                    <span>
                      <strong>{g.extension_key}</strong> (+{g.units}) · {g.scope_type} · {g.revoked_at ? "Revoked" : "Active"}
                    </span>
                    {!g.revoked_at && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void revokeGrant(g.id)}
                        className="inline-flex min-h-9 items-center gap-1 rounded border border-rose-300 px-2.5 font-semibold text-rose-800"
                      >
                        <AppIcon name="trash-2" size={12} /> Revoke
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </article>

            <article className="rounded-2xl border border-slate-200 bg-white p-5">
              <h2 className="text-base font-bold">Billing &amp; quota inquiries</h2>
              <div className="mt-3 space-y-2">
                {complaints.map((c) => (
                  <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 p-3 text-xs">
                    <div>
                      <strong className="uppercase">{c.category}</strong>
                      <span className="ml-2 rounded bg-slate-100 px-2 py-0.5">{c.status}</span>
                      <p className="mt-1 text-slate-700">{c.summary}</p>
                    </div>
                    {["open", "investigating"].includes(c.status) && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void resolveComplaint(c.id, "resolved")}
                        className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-[#0F52BA] px-3 font-semibold text-white"
                      >
                        <AppIcon name="check" size={13} /> Resolve
                      </button>
                    )}
                  </div>
                ))}
                {complaints.length === 0 && <p className="text-xs text-slate-500">No open billing inquiries.</p>}
              </div>
            </article>
          </section>
        )}

        {tab === "workspaces" && (
          <section className="space-y-4">
            <div className="flex flex-wrap gap-2 rounded-xl border border-slate-200 bg-white p-4">
              <input
                type="search"
                value={wsSearch}
                onChange={(e) => setWsSearch(e.target.value)}
                placeholder="Search workspace name, slug, or UUID..."
                className="min-h-9 flex-1 rounded-lg border border-slate-300 px-3 text-xs"
              />
              <button
                type="button"
                onClick={() => void loadWorkspaces()}
                className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-[#1B3764] px-4 text-xs font-semibold text-white"
              >
                <AppIcon name="search" size={13} /> Search
              </button>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4 grid gap-2 sm:grid-cols-2">
              <select
                value={restrictType}
                onChange={(e) => setRestrictType(e.target.value)}
                className="min-h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs"
              >
                <option value="support_hold">Support hold</option>
                <option value="publishing_paused">Pause publishing</option>
                <option value="ai_paused">Pause cloud AI</option>
                <option value="account_restricted">Account restricted</option>
              </select>
              <input
                type="text"
                value={wsReason}
                onChange={(e) => setWsReason(e.target.value)}
                placeholder="Mandatory audit reason for applying or lifting hold"
                className="min-h-9 rounded-lg border border-slate-300 px-3 text-xs"
              />
            </div>

            <div className="space-y-2">
              {workspaces.map((ws) => (
                <article key={ws.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 text-xs">
                  <div>
                    <h3 className="text-sm font-bold">{ws.name}</h3>
                    <p className="font-mono text-slate-500">
                      {ws.id} · {ws.activeBrands} brands · {ws.subscription?.plan_key ?? "free"} ({ws.subscription?.payment_status ?? "free"})
                    </p>
                    {ws.activeRestrictions.map((r) => (
                      <div key={r.id} className="mt-1 flex items-center gap-2 text-rose-800">
                        <span className="rounded bg-rose-50 px-2 py-0.5 font-semibold">{r.restriction_type}</span>
                        <span>{r.reason}</span>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void toggleRestriction("lift_restriction", { restrictionId: r.id })}
                          className="inline-flex min-h-9 items-center gap-1 rounded border border-slate-300 px-2.5 text-slate-800"
                        >
                          <AppIcon name="check" size={12} /> Lift
                        </button>
                      </div>
                    ))}
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void toggleRestriction("apply_restriction", { workspaceId: ws.id, restrictionType: restrictType })}
                    className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-rose-300 px-3 font-semibold text-rose-800"
                  >
                    <AppIcon name="shield" size={13} /> Apply hold
                  </button>
                </article>
              ))}
            </div>
          </section>
        )}

        {tab === "audit" && (
          <section className="space-y-6">
            {initialRole === "super_admin" && (
              <article className="rounded-2xl border border-slate-200 bg-white p-5">
                <h2 className="text-base font-bold">Assign platform admin role</h2>
                <form onSubmit={assignAdmin} className="mt-3 grid gap-2 sm:grid-cols-3">
                  <input
                    type="email"
                    required
                    value={newAdminEmail}
                    onChange={(e) => setNewAdminEmail(e.target.value)}
                    placeholder="Registered operator email"
                    className="min-h-9 rounded-lg border border-slate-300 px-3 text-xs"
                  />
                  <select
                    value={newAdminRole}
                    onChange={(e) => setNewAdminRole(e.target.value)}
                    className="min-h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs"
                  >
                    <option value="support_agent">Support Agent</option>
                    <option value="billing_admin">Billing Admin</option>
                    <option value="security_auditor">Security Auditor</option>
                    <option value="read_only_admin">Read-Only Admin</option>
                    <option value="super_admin">Super Admin</option>
                  </select>
                  <input
                    type="text"
                    required
                    minLength={3}
                    value={adminReason}
                    onChange={(e) => setAdminReason(e.target.value)}
                    placeholder="Audit reason"
                    className="min-h-9 rounded-lg border border-slate-300 px-3 text-xs"
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg bg-[#1B3764] px-4 text-xs font-semibold text-white"
                  >
                    <AppIcon name="shield" size={13} /> Grant role
                  </button>
                </form>
              </article>
            )}

            <article className="rounded-2xl border border-slate-200 bg-white p-5">
              <h2 className="text-base font-bold">Platform administrators</h2>
              <div className="mt-3 space-y-2 text-xs">
                {admins.map((a) => (
                  <div key={a.user_id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2">
                    <span>
                      <strong>{a.email || a.user_id}</strong> · {a.role} ({a.status})
                    </span>
                    <span className="text-slate-500">{a.require_mfa ? "MFA required" : "Standard"}</span>
                  </div>
                ))}
                {admins.length === 0 && <p className="text-slate-500">No database admin records yet (bootstrap env active).</p>}
              </div>
            </article>

            <article className="rounded-2xl border border-slate-200 bg-white p-5">
              <h2 className="text-base font-bold">Immutable admin audit log</h2>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full min-w-[540px] text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-2 pr-3">Action</th>
                      <th className="py-2 pr-3">Role</th>
                      <th className="py-2 pr-3">Target</th>
                      <th className="py-2 pr-3">Reason</th>
                      <th className="py-2">Timestamp</th>
                    </tr>
                  </thead>
                  <tbody>
                    {auditLogs.map((log) => (
                      <tr key={log.id} className="border-b border-slate-100">
                        <td className="py-2 pr-3 font-mono font-semibold">{log.action}</td>
                        <td className="py-2 pr-3">{log.actor_role}</td>
                        <td className="py-2 pr-3">{log.target_type}</td>
                        <td className="py-2 pr-3">{log.reason}</td>
                        <td className="py-2 text-slate-500">{new Date(log.created_at).toLocaleString("en-GB", { timeZone: "Africa/Kampala" })}</td>
                      </tr>
                    ))}
                    {auditLogs.length === 0 && (
                      <tr>
                        <td colSpan={5} className="py-4 text-slate-500">No audit entries recorded yet.</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </article>
          </section>
        )}
      </div>
    </main>
  );
}
