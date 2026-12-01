"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import AppIcon from "@/components/app-icon";

type Tab =
  | "overview"
  | "support"
  | "billing"
  | "extensions"
  | "workspaces"
  | "economics"
  | "validation"
  | "backups"
  | "audit";

type OverviewData = {
  admin: { userId: string; email: string | null; role: string; source: string; aal?: string | null };
  emailDeliveryConfigured: boolean;
  emailProvider?: string;
  bootstrapWarning?: string | null;
  degraded?: boolean;
  unavailableMetrics?: string[];
  metrics: {
    totalWorkspaces: number | null;
    openTickets: number | null;
    newTickets: number | null;
    urgentTickets: number | null;
    avgCsat: number | null;
    csatResponses: number;
    pendingUpgrades: number | null;
    openBillingComplaints: number | null;
    activeWorkspaceRestrictions: number | null;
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
  assigned_to: string | null;
  assigned_to_email?: string | null;
  first_admin_read_at?: string | null;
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
  current_plan_key?: string | null;
  request_key?: string | null;
  progress_stage?: string | null;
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

type WorkspaceUsageMini = {
  planLabel: string;
  degraded: boolean;
  usage: {
    brands: number | null;
    accounts: number | null;
    publications: number | null;
    ai_actions: number | null;
    storage_mb: number | null;
  };
  limits: {
    brands: number | null;
    accounts: number | null;
    publications: number | null;
    ai_actions: number | null;
    storage_mb: number | null;
  };
  storageThreshold: {
    level: string;
    usedPct: number | null;
  };
};

type WorkspaceItem = {
  id: string;
  name: string;
  slug: string;
  activeBrands: number | null;
  subscription: {
    plan_key: string;
    payment_status: string;
    access_grant_source?: string | null;
    classification?: {
      displayBadge: string;
      isVerifiedPaid: boolean;
      accessSource: string;
    };
  } | null;
  activeRestrictions: Array<{ id: string; restriction_type: string; reason: string; created_at: string }>;
  usageSummary?: WorkspaceUsageMini | null;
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

type ResearchStoragePkg = {
  key: string;
  label: string;
  storage_gib: number;
  storage_mib: number;
  research_monthly_usd_cents: number;
  is_research_only: boolean;
  is_active_for_billing: boolean;
  notes?: string | null;
};

type BackupManifestItem = {
  id: string;
  workspace_id: string;
  asset_count: number;
  total_bytes: number;
  sha256_manifest_digest: string;
  backup_target: string;
  recovery_verified_at: string | null;
  verified_by_test: boolean;
  is_synthetic: boolean;
  status: string;
  notes: string | null;
  created_at: string;
};

type ResearchReport = {
  generatedAt: string;
  degraded: boolean;
  unavailableMetrics: string[];
  costDisclosure: {
    costSource: string;
    providerInvoiceAvailable: boolean;
    methodologyNote: string;
  };
  infrastructureEconomics: {
    totalStoredBytes: number;
    totalAllocatedMb: number;
    utilizationPct: number;
    monthlyUploads: number;
    monthlyDownloads: number;
    monthlyEgressBytes: number;
    monthlyOperationCount: number;
    cacheTelemetry: {
      measuredEvents: number;
      cacheHitCount: number;
      cacheHitPct: number | null;
    };
    aiActionsConsumedThisMonth: number;
    supportWorkload: {
      totalTickets: number;
      openTickets: number;
      medianFirstResponseHours: number | null;
      avgCsat: number | null;
    };
    avgEstimatedCostPerCustomerUsd: number;
    costByCategory: Array<{ category: string; workspaces: number; estimatedMonthlyUsd: number; storedBytes: number }>;
    hybridStorageComparison: {
      storedGiB: number;
      egressGiB: number;
      supabaseEstimatedUsd: number;
      r2EstimatedUsd: number;
      monthlySavingsWithR2Usd: number;
    };
    topWorkspaces: Array<{
      workspaceId: string;
      name: string;
      isInternal: boolean;
      planKey: string;
      accessClassification: string;
      storedBytes: number;
      allocatedMb: number;
      monthlyUploads: number;
      monthlyDownloads: number;
      aiActionsUsed: number;
      estimatedMonthlyCostUsd: number;
    }>;
  };
  storagePackageResearch: ResearchStoragePkg[];
  businessValidation: {
    registeredRealOrgs: number;
    internalTestOrgsExcluded: number;
    activatedRealOrgs: number;
    activationRatePct: number;
    meaningfulWorkflowsCompleted: number;
    medianTimeToFirstValueHours: number | null;
    retentionCohorts: Array<{
      days: number;
      eligibleOrgs: number;
      retainedOrgs: number;
      ratePct: number | null;
      status: string;
    }>;
    customerOutcomes: {
      recordedOutcomesCount: number;
      reportedRevenueValue: number;
      csatCount: number;
      avgCsat: number | null;
    };
    recommendationEffectiveness: {
      recordedEvents: number;
      adoptedCount: number;
      dismissedCount: number;
      adoptionRatePct: number | null;
    };
    supportRequirementsPerActiveOrg: number | null;
  };
  backupManifests: BackupManifestItem[];
};

function fmtBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const units = ["B", "KiB", "MiB", "GiB"];
  let idx = 0;
  let val = bytes;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx += 1;
  }
  return `${val >= 10 ? Math.round(val) : val.toFixed(1)} ${units[idx]}`;
}

export default function AdminConsole({
  initialRole,
  initialEmail,
  initialSource,
  bootstrapWarning,
}: {
  initialRole: string;
  initialEmail: string | null;
  initialSource?: string;
  bootstrapWarning?: string | null;
}) {
  const [tab, setTab] = useState<Tab>("overview");
  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [tickets, setTickets] = useState<TicketItem[]>([]);
  const [ticketStatusFilter, setTicketStatusFilter] = useState("all");
  const [ticketUnreadOnly, setTicketUnreadOnly] = useState(false);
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
  const [researchPackages, setResearchPackages] = useState<ResearchStoragePkg[]>([]);
  const [grantWorkspaceId, setGrantWorkspaceId] = useState("");
  const [grantKey, setGrantKey] = useState("publications");
  const [grantUnits, setGrantUnits] = useState("50");
  const [grantDays, setGrantDays] = useState("30");
  const [billingReason, setBillingReason] = useState("");

  const [workspaces, setWorkspaces] = useState<WorkspaceItem[]>([]);
  const [wsSearch, setWsSearch] = useState("");
  const [wsPage, setWsPage] = useState(1);
  const [wsTotal, setWsTotal] = useState<number | null>(null);
  const [restrictType, setRestrictType] = useState("support_hold");
  const [wsReason, setWsReason] = useState("");

  const [research, setResearch] = useState<ResearchReport | null>(null);
  const [manifests, setManifests] = useState<BackupManifestItem[]>([]);
  const [backupWsId, setBackupWsId] = useState("");
  const [backupReason, setBackupReason] = useState("");
  const [backupConfirm, setBackupConfirm] = useState(false);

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
    const qs = new URLSearchParams({
      status: ticketStatusFilter,
      ...(ticketUnreadOnly ? { unread: "1" } : {}),
    }).toString();
    const res = await fetch(`/api/admin/support?${qs}`, { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      setTickets(Array.isArray(data.tickets) ? data.tickets : []);
    }
  }, [ticketStatusFilter, ticketUnreadOnly]);

  const loadTicketDetail = useCallback(async (id: string) => {
    setSelectedTicketId(id);
    const res = await fetch(`/api/admin/support/${encodeURIComponent(id)}`, { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      setSelectedTicketDetail(data);
      setNextTicketStatus(data.ticket.status);
      setNextTicketPriority(data.ticket.priority);
      setTickets((prev) =>
        prev.map((row) => (row.id === id ? { ...row, first_admin_read_at: data.ticket.first_admin_read_at ?? row.first_admin_read_at } : row)),
      );
    }
  }, []);

  const loadBilling = useCallback(async () => {
    const [billRes, resRes] = await Promise.all([
      fetch("/api/admin/billing", { cache: "no-store" }),
      fetch("/api/admin/research", { cache: "no-store" }),
    ]);
    if (billRes.ok) {
      const data = await billRes.json();
      setUpgrades(data.upgrades ?? []);
      setComplaints(data.complaints ?? []);
      setExtensions(data.extensions ?? []);
    }
    if (resRes.ok) {
      const rd = (await resRes.json()) as ResearchReport;
      setResearchPackages(rd.storagePackageResearch ?? []);
    }
  }, []);

  const loadWorkspaces = useCallback(async () => {
    const res = await fetch(`/api/admin/workspaces?q=${encodeURIComponent(wsSearch)}&page=${wsPage}`, { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      setWorkspaces(data.workspaces ?? []);
      setWsTotal(typeof data.total === "number" ? data.total : null);
      if (!grantWorkspaceId && data.workspaces?.[0]?.id) setGrantWorkspaceId(data.workspaces[0].id);
      if (!backupWsId && data.workspaces?.[0]?.id) setBackupWsId(data.workspaces[0].id);
    } else {
      setWorkspaces([]);
      setWsTotal(null);
      setErrorMsg("Customer search is temporarily unavailable.");
    }
  }, [wsSearch, wsPage, grantWorkspaceId, backupWsId]);

  const loadResearch = useCallback(async () => {
    const res = await fetch("/api/admin/research", { cache: "no-store" });
    if (res.ok) {
      const rd = (await res.json()) as ResearchReport;
      setResearch(rd);
      setResearchPackages(rd.storagePackageResearch ?? []);
    }
  }, []);

  const loadBackups = useCallback(async () => {
    const [bRes, wRes] = await Promise.all([
      fetch("/api/admin/backups", { cache: "no-store" }),
      fetch("/api/admin/workspaces", { cache: "no-store" }),
    ]);
    if (bRes.ok) {
      const bd = await bRes.json();
      setManifests(bd.manifests ?? []);
    }
    if (wRes.ok) {
      const wd = await wRes.json();
      if (!backupWsId && wd.workspaces?.[0]?.id) setBackupWsId(wd.workspaces[0].id);
    }
  }, [backupWsId]);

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
      const qs = new URLSearchParams({
        status: ticketStatusFilter,
        ...(ticketUnreadOnly ? { unread: "1" } : {}),
      }).toString();
      void fetch(`/api/admin/support?${qs}`, { cache: "no-store" })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (!cancelled && data) setTickets(Array.isArray(data.tickets) ? data.tickets : []);
        });
    } else if (tab === "billing" || tab === "extensions") {
      void Promise.all([
        fetch("/api/admin/billing", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)),
        fetch("/api/admin/research", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)),
        fetch("/api/admin/workspaces", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)),
      ]).then(([billData, resData, wsData]) => {
        if (cancelled) return;
        if (billData) {
          setUpgrades(billData.upgrades ?? []);
          setComplaints(billData.complaints ?? []);
          setExtensions(billData.extensions ?? []);
        }
        if (resData) setResearchPackages((resData as ResearchReport).storagePackageResearch ?? []);
        if (wsData?.workspaces) {
          setWorkspaces(wsData.workspaces);
          if (wsData.workspaces[0]?.id) setGrantWorkspaceId((prev) => prev || wsData.workspaces[0].id);
        }
      });
    } else if (tab === "workspaces") {
      void fetch(`/api/admin/workspaces?q=${encodeURIComponent(wsSearch)}&page=${wsPage}`, { cache: "no-store" })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (!cancelled && data) {
            setWorkspaces(data.workspaces ?? []);
            setWsTotal(typeof data.total === "number" ? data.total : null);
            if (data.workspaces?.[0]?.id) {
              setGrantWorkspaceId((prev) => prev || data.workspaces[0].id);
            }
          }
        });
    } else if (tab === "economics" || tab === "validation") {
      void fetch("/api/admin/research", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (!cancelled && data) {
            const rd = data as ResearchReport;
            setResearch(rd);
            setResearchPackages(rd.storagePackageResearch ?? []);
          }
        });
    } else if (tab === "backups") {
      void Promise.all([
        fetch("/api/admin/backups", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)),
        fetch("/api/admin/workspaces", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)),
      ]).then(([bData, wData]) => {
        if (cancelled) return;
        if (bData) setManifests(bData.manifests ?? []);
        if (wData?.workspaces?.[0]?.id) {
          setWorkspaces(wData.workspaces);
          setBackupWsId((prev) => prev || wData.workspaces[0].id);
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
  }, [tab, ticketStatusFilter, ticketUnreadOnly, wsSearch, wsPage]);

  async function runTicketUpdate(e: React.FormEvent, assignToMe?: boolean) {
    e.preventDefault();
    if (!selectedTicketId || busy) return;
    setBusy(true);
    setErrorMsg("");
    setNotice("");
    try {
      const payload: Record<string, unknown> = {
        status: nextTicketStatus,
        priority: nextTicketPriority,
        reason: ticketReason || (assignToMe ? "Assigned ticket in Admin Console" : "Updated ticket state in Admin Console"),
        confirmed: true,
      };
      if (assignToMe && overview?.admin.userId) {
        payload.assignedTo = overview.admin.userId;
      }
      const res = await fetch(`/api/admin/support/${encodeURIComponent(selectedTicketId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Update failed.");
      setNotice(assignToMe ? "Ticket assigned to you and audited." : "Ticket status updated and audited.");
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
      if (isInternalNote) {
        setNotice("Internal staff note recorded.");
      } else if (data.deliveryStatus === "sent") {
        setNotice(`Reply saved and emailed via Resend (ID: ${data.providerMessageId ?? "confirmed"}).`);
      } else if (data.deliveryStatus === "failed") {
        setErrorMsg(`Reply saved in-app, but email delivery failed: ${data.deliveryError ?? "provider error"}`);
      } else {
        setNotice("Reply saved in Support Centre only — outbound email is NOT configured (RESEND_API_KEY missing).");
      }
      await Promise.all([loadTicketDetail(selectedTicketId), loadTickets(), loadOverview()]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Reply failed.");
    } finally {
      setBusy(false);
    }
  }

  async function reviewUpgrade(upgradeId: string, decision: string, applyWorkspacePlan: boolean) {
    if (busy) return;
    const reason = billingReason.trim() || `Admin ${decision} billing request`;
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
      setNotice(`Request marked ${decision}${applyWorkspacePlan ? " (entitlements applied cleanly)" : ""}.`);
      setBillingReason("");
      await Promise.all([loadBilling(), loadOverview()]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Action failed.");
    } finally {
      setBusy(false);
    }
  }

  async function updateResearchPackage(pkgKey: string, nextCents: number) {
    if (busy) return;
    setBusy(true);
    setErrorMsg("");
    setNotice("");
    try {
      const res = await fetch("/api/admin/billing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update_storage_research_price",
          key: pkgKey,
          researchMonthlyUsdCents: nextCents,
          reason: billingReason.trim() || `Adjusted Team B research package ${pkgKey} target price`,
          confirmed: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Research price update failed.");
      setNotice(`Updated research price for ${pkgKey} to $${(nextCents / 100).toFixed(2)}/mo (inactive for customer billing).`);
      await loadBilling();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Update failed.");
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

  async function runBackupAction(action: "snapshot_manifest" | "verify_isolated_recovery") {
    if (busy || !backupWsId || !backupConfirm) return;
    setBusy(true);
    setErrorMsg("");
    setNotice("");
    try {
      const res = await fetch("/api/admin/backups", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          workspaceId: backupWsId,
          reason: backupReason.trim() || `Executed ${action} in Admin Console`,
          confirmed: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Backup operation failed.");
      setNotice(
        action === "verify_isolated_recovery"
          ? `Isolated test asset recovery verified (${data.manifest?.status}). Customer media untouched.`
          : `Read-only backup manifest recorded (${data.manifest?.asset_count ?? 0} objects).`,
      );
      setBackupReason("");
      setBackupConfirm(false);
      await loadBackups();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Backup operation failed.");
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
      await Promise.all([loadAuditAndAdmins(), loadOverview()]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Role assignment failed.");
    } finally {
      setBusy(false);
    }
  }

  const tabs: Array<{ id: Tab; label: string; icon: string; badge?: number | null }> = [
    { id: "overview", label: "Overview", icon: "layout-grid" },
    { id: "support", label: "Support inbox", icon: "help-circle", badge: overview?.metrics.openTickets ?? null },
    {
      id: "billing",
      label: "Plans & Billing",
      icon: "credit-card",
      badge:
        overview?.metrics.pendingUpgrades != null || overview?.metrics.openBillingComplaints != null
          ? (overview?.metrics.pendingUpgrades ?? 0) + (overview?.metrics.openBillingComplaints ?? 0)
          : null,
    },
    { id: "extensions", label: "Extensions & Capacity", icon: "package" },
    { id: "workspaces", label: "Customers", icon: "briefcase", badge: overview?.metrics.activeWorkspaceRestrictions ?? null },
    { id: "economics", label: "Infrastructure", icon: "bar-chart-3" },
    { id: "validation", label: "Validation & Cohorts", icon: "trending-up" },
    { id: "backups", label: "Backups & Recovery", icon: "shield" },
    { id: "audit", label: "Admins & Audit", icon: "lock" },
  ];

  const workspaceNameMap = new Map(workspaces.map((w) => [w.id, w.name]));
  const fmtMetric = (val: number | null | undefined) => (val === null || val === undefined ? "Unavailable" : String(val));
  const attentionQueue: Array<{ label: string; target: Tab; unreadOnly: boolean }> = [
    ...(overview?.metrics.urgentTickets && overview.metrics.urgentTickets > 0
      ? [{ label: `${overview.metrics.urgentTickets} urgent ticket${overview.metrics.urgentTickets === 1 ? "" : "s"}`, target: "support" as Tab, unreadOnly: false }]
      : []),
    ...(overview?.metrics.newTickets && overview.metrics.newTickets > 0
      ? [{ label: `${overview.metrics.newTickets} unread ticket${overview.metrics.newTickets === 1 ? "" : "s"}`, target: "support" as Tab, unreadOnly: true }]
      : []),
    ...(overview?.metrics.pendingUpgrades && overview.metrics.pendingUpgrades > 0
      ? [{ label: `${overview.metrics.pendingUpgrades} pending billing request${overview.metrics.pendingUpgrades === 1 ? "" : "s"}`, target: "billing" as Tab, unreadOnly: false }]
      : []),
    ...(overview?.metrics.openBillingComplaints && overview.metrics.openBillingComplaints > 0
      ? [{ label: `${overview.metrics.openBillingComplaints} billing inquiry${overview.metrics.openBillingComplaints === 1 ? "" : "s"}`, target: "billing" as Tab, unreadOnly: false }]
      : []),
  ];

  return (
    <main className="bm-admin-console min-h-screen bg-[#f4f6fa] px-4 py-6 text-slate-900 sm:px-8">
      <div className="mx-auto w-full max-w-7xl space-y-4">
        <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[#6500D4]">ARSTARCOM</p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight">Platform Admin Console</h1>
            <p className="mt-1 text-xs text-slate-600">
              Signed in as {initialEmail || "Operator"} · Role: <strong>{initialRole}</strong> · Auth level:{" "}
              <strong>{overview?.admin.aal?.toUpperCase() || "AAL2"}</strong>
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
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[#6500D4] bg-white px-3 py-1.5 text-xs font-semibold text-[#6500D4]"
            >
              <AppIcon name="help-circle" size={14} /> Support portal
            </Link>
          </div>
        </header>

        {(overview?.bootstrapWarning ?? bootstrapWarning) && (
          <div role="status" className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-950">
            <strong>Bootstrap Mode Notice ({initialSource ?? overview?.admin.source ?? "bootstrap_env"}):</strong>{" "}
            {overview?.bootstrapWarning ?? bootstrapWarning}
          </div>
        )}

        {overview?.degraded && (
          <div role="status" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-900">
            <strong>Telemetry Degraded:</strong> Failed to query{" "}
            {(overview.unavailableMetrics ?? []).join(", ")}. Affected counters show Unavailable instead of misleading zeroes.
          </div>
        )}

        <nav className="flex flex-wrap gap-2" aria-label="Admin sections">
          {tabs.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg border px-3.5 py-1.5 text-xs font-semibold ${
                tab === item.id
                  ? "border-[#6500D4] bg-[#6500D4] text-white"
                  : "border-slate-300 bg-white text-slate-800 hover:border-slate-400"
              }`}
            >
              <AppIcon name={item.icon} size={14} /> {item.label}
              {item.badge != null && item.badge > 0 && (
                <span className={`ml-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-bold ${tab === item.id ? "bg-white/20 text-white" : "bg-violet-100 text-[#6500D4]"}`}>
                  {item.badge}
                </span>
              )}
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
          <section className="space-y-4">
            <h2 className="text-lg font-bold">What needs your attention?</h2>
            {attentionQueue.length > 0 && (
              <div className="rounded-xl border border-[#6500D4]/25 bg-violet-50/60 p-4" role="region" aria-label="Guided operator action queue">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <strong className="text-xs font-bold uppercase tracking-wider text-[#6500D4]">Priority triage queue</strong>
                  <span className="text-xs text-slate-600">{attentionQueue.length} active queue{attentionQueue.length === 1 ? "" : "s"}</span>
                </div>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {attentionQueue.map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => {
                        if (item.unreadOnly) setTicketUnreadOnly(true);
                        setTab(item.target);
                      }}
                      className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[#6500D4]/30 bg-white px-3 py-1.5 text-xs font-semibold text-[#1B3764] hover:border-[#6500D4]"
                    >
                      <AppIcon name="arrow-right" size={12} /> {item.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {[
                {
                  target: "support" as const,
                  label: "Open support tickets",
                  value: fmtMetric(overview?.metrics.openTickets),
                  sub: `${fmtMetric(overview?.metrics.newTickets)} new · ${fmtMetric(overview?.metrics.urgentTickets)} urgent`,
                },
                {
                  target: "billing" as const,
                  label: "Pending billing requests",
                  value: fmtMetric(overview?.metrics.pendingUpgrades),
                  sub: `${fmtMetric(overview?.metrics.openBillingComplaints)} billing inquiries`,
                },
                {
                  target: "workspaces" as const,
                  label: "Active holds",
                  value: fmtMetric(overview?.metrics.activeWorkspaceRestrictions),
                  sub: `${fmtMetric(overview?.metrics.totalWorkspaces)} total workspaces`,
                },
                {
                  target: "support" as const,
                  label: "Support CSAT",
                  value: overview?.metrics.avgCsat ?? "—",
                  sub: `${overview?.metrics.csatResponses ?? 0} rated tickets`,
                },
              ].map((kpi) => (
                <button type="button" key={kpi.label} onClick={() => setTab(kpi.target)} className="rounded-xl border border-slate-200 bg-white p-4 text-left hover:border-[#6500D4] focus-visible:outline-2 focus-visible:outline-[#6500D4]">
                  <p className="text-xs font-semibold text-slate-500">{kpi.label}</p>
                  <strong className="mt-1 block text-2xl font-bold text-[#1B3764]">{kpi.value}</strong>
                  <small className="text-xs text-slate-600">{kpi.sub}</small>
                  <span className="mt-3 block text-xs font-semibold text-[#6500D4]">Open <AppIcon name="arrow-right" size={12} /></span>
                </button>
              ))}
            </div>

            <div className="grid gap-2 sm:grid-cols-4">
              {([
                { id: "workspaces", label: "Find customer", icon: "users" },
                { id: "billing", label: "Review plan requests", icon: "credit-card" },
                { id: "extensions", label: "Manage extensions", icon: "package" },
                { id: "validation", label: "Business cohorts", icon: "trending-up" },
              ] as const).map((action) => (
                <button key={action.id} type="button" onClick={() => setTab(action.id)} className="flex min-h-12 items-center gap-2 rounded-xl border border-slate-200 bg-white p-3 text-left text-sm font-semibold text-[#1B3764] hover:border-[#6500D4]">
                  <AppIcon name={action.icon} size={18} />
                  {action.label}
                </button>
              ))}
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4 text-xs text-slate-700">
              <strong>Support email provider:</strong>{" "}
              {overview?.emailDeliveryConfigured
                ? `Resend HTTP API configured (${overview.emailProvider ?? "resend"}) alongside in-app Support Centre.`
                : "Not configured — RESEND_API_KEY is absent. Replies save to in-app Support Centre only and are marked email_not_configured."}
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
                <label className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-300 px-3 text-xs font-medium">
                  <input
                    type="checkbox"
                    checked={ticketUnreadOnly}
                    onChange={(e) => setTicketUnreadOnly(e.target.checked)}
                  />
                  Unread only
                </label>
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
                  <article key={t.id} className={`rounded-xl border bg-white p-4 ${!t.first_admin_read_at ? "border-[#6500D4]" : "border-slate-200"}`}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono text-xs font-bold text-[#6500D4]">
                            {t.ticket_number || t.id.slice(0, 8)}
                          </span>
                          {!t.first_admin_read_at && (
                            <span className="rounded-full bg-violet-100 px-2 py-0.5 text-[10px] font-bold uppercase text-[#6500D4]">
                              Unread
                            </span>
                          )}
                          <span className="text-xs text-slate-500">{t.status} · {t.priority}</span>
                        </div>
                        <h3 className="mt-1 truncate text-sm font-bold">{t.subject || t.category}</h3>
                        <p className="text-xs text-slate-600">
                          {t.contact_email || "No email"} · {t.plan_tier_snapshot || "unknown tier"}
                          {t.assigned_to_email ? ` · Assigned: ${t.assigned_to_email}` : ""}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void loadTicketDetail(t.id)}
                        className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-[#6500D4] px-3 text-xs font-semibold text-[#6500D4]"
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
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h3 className="text-base font-bold">
                        {selectedTicketDetail.ticket.ticket_number} · {selectedTicketDetail.ticket.subject || "Ticket"}
                      </h3>
                      <p className="text-xs text-slate-600">
                        {selectedTicketDetail.ticket.contact_email}
                        {selectedTicketDetail.ticket.assigned_to_email
                          ? ` · Assignee: ${selectedTicketDetail.ticket.assigned_to_email}`
                          : " · Unassigned"}
                      </p>
                    </div>
                    {overview?.admin.userId && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={(e) => void runTicketUpdate(e, true)}
                        className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-slate-300 px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <AppIcon name="users" size={12} /> Assign to me
                      </button>
                    )}
                  </div>

                  <form onSubmit={(e) => void runTicketUpdate(e, false)} className="grid gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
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
                      className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg bg-[#6500D4] px-3 text-xs font-semibold text-white"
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
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <strong className="uppercase">{m.is_internal_note ? "Internal note" : m.author_type}</strong>
                          {m.author_type === "admin" && !m.is_internal_note && (
                            <span className="rounded bg-white/80 px-1.5 py-0.5 text-[11px] font-medium text-slate-700">
                              {m.delivery_status}
                            </span>
                          )}
                        </div>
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
                      className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-[#6500D4] px-4 text-xs font-semibold text-white disabled:opacity-50"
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
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-950">
              <strong>Paid vs Admin Grant Separation:</strong> Manual admin approvals grant entitlements with{" "}
              <code className="font-mono">payment_status = admin_granted</code> or <code className="font-mono">trialing</code> — NEVER{" "}
              <code className="font-mono">active</code> (Verified Paid). Standalone storage/add-on approvals add scoped grants without changing the primary plan.
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <label className="block text-xs font-semibold text-slate-700">
                Required audit reason for billing changes
                <input
                  type="text"
                  value={billingReason}
                  onChange={(e) => setBillingReason(e.target.value)}
                  placeholder="e.g. Approved 14-day Pro test entitlement or standalone storage pack"
                  className="mt-1 min-h-9 w-full rounded-lg border border-slate-300 px-3 text-sm"
                />
              </label>
            </div>

            <article className="rounded-2xl border border-slate-200 bg-white p-5">
              <h2 className="text-base font-bold">Plan upgrade, storage &amp; add-on review queue</h2>
              <div className="mt-3 space-y-2">
                {upgrades.map((u) => {
                  const isAddonOrStorage = u.request_type === "storage_package" || u.request_type === "extension";
                  return (
                    <div key={u.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-3 text-xs">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <strong className="text-sm uppercase">{(u.request_key || u.plan_key).replace(/_/g, " ")}</strong>
                          <span className="rounded bg-slate-100 px-2 py-0.5 font-semibold">{u.request_type.replace(/_/g, " ")}</span>
                          <span className="rounded bg-violet-50 px-2 py-0.5 font-semibold text-[#6500D4]">{u.progress_stage || u.status}</span>
                        </div>
                        <p className="mt-1 font-mono text-slate-500">
                          Workspace: {workspaceNameMap.get(u.workspace_id) || u.workspace_id}
                          {u.current_plan_key && isAddonOrStorage ? ` · retains ${u.current_plan_key}` : ""}
                          {u.requested_units ? ` · ${u.requested_units} units` : ""}
                        </p>
                        {u.notes && <p className="mt-1 text-slate-600">{u.notes}</p>}
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void reviewUpgrade(u.id, "approved", true)}
                          className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-[#187348] px-3 font-semibold text-white"
                        >
                          <AppIcon name="check" size={13} />{" "}
                          {isAddonOrStorage ? "Grant add-on (keep plan)" : "Grant plan (admin_granted)"}
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void reviewUpgrade(u.id, "test_granted", true)}
                          className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-[#6500D4] px-3 font-semibold text-white"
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
                  );
                })}
                {upgrades.length === 0 && <p className="text-xs text-slate-500">No pending billing requests.</p>}
              </div>
            </article>

            <article className="rounded-2xl border border-slate-200 bg-white p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold">Research Storage Packages (Configurable / Inactive for Billing)</h2>
                  <p className="text-xs text-slate-600">
                    Team B commercial pricing research options (1 GB–100 GB). Stored in{" "}
                    <code className="font-mono">arstar_storage_package_research</code> and never billed to customers.
                  </p>
                </div>
                <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-900">
                  Research Only
                </span>
              </div>
              <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {researchPackages.map((pkg) => (
                  <div key={pkg.key} className="rounded-xl border border-slate-200 p-3 text-xs">
                    <div className="flex items-center justify-between">
                      <strong>{pkg.label}</strong>
                      <span className="font-semibold text-[#6500D4]">
                        ${(pkg.research_monthly_usd_cents / 100).toFixed(2)}/mo
                      </span>
                    </div>
                    <p className="mt-1 text-slate-500">
                      {pkg.storage_gib} GiB · {pkg.is_active_for_billing ? "Active billing" : "Inactive for billing"}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void updateResearchPackage(pkg.key, pkg.research_monthly_usd_cents + 50)}
                        className="inline-flex min-h-9 items-center gap-1 rounded border border-slate-300 px-2.5 font-medium text-slate-700"
                      >
                        <AppIcon name="plus" size={12} /> $0.50
                      </button>
                      <button
                        type="button"
                        disabled={busy || pkg.research_monthly_usd_cents <= 49}
                        onClick={() => void updateResearchPackage(pkg.key, Math.max(49, pkg.research_monthly_usd_cents - 50))}
                        className="inline-flex min-h-9 items-center gap-1 rounded border border-slate-300 px-2.5 font-medium text-slate-700 disabled:opacity-40"
                      >
                        <AppIcon name="x" size={12} /> -$0.50
                      </button>
                    </div>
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
                        className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-[#6500D4] px-3 font-semibold text-white"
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

        {tab === "extensions" && (
          <section className="space-y-6">
            <article className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
              <h2 className="text-base font-bold">Grant standalone capacity or feature extension</h2>
              <p className="text-xs text-slate-600">
                Additive capacity and capability grants retain the workspace&apos;s primary subscription plan and write an immutable audit entry.
              </p>
              <label className="block text-xs font-semibold text-slate-700">
                Required audit reason
                <input
                  type="text"
                  value={billingReason}
                  onChange={(e) => setBillingReason(e.target.value)}
                  placeholder="e.g. Granted 5 GB extra storage for onboarding pilot"
                  className="mt-1 min-h-9 w-full rounded-lg border border-slate-300 px-3 text-xs"
                />
              </label>
              <form onSubmit={grantExtension} className="grid gap-3 sm:grid-cols-4">
                <select
                  aria-label="Target workspace"
                  value={grantWorkspaceId}
                  onChange={(e) => setGrantWorkspaceId(e.target.value)}
                  className="min-h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs sm:col-span-2"
                >
                  {workspaces.map((ws) => (
                    <option key={ws.id} value={ws.id}>
                      {ws.name} ({ws.id.slice(0, 8)})
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Extension key"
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
                  <option value="recurringWorkflows">Recurring workflows</option>
                  <option value="bulkDesign">Bulk design</option>
                  <option value="crm">CRM automation</option>
                  <option value="conversionAnalytics">Conversion analytics</option>
                </select>
                <div className="flex gap-2">
                  <input
                    type="number"
                    min={1}
                    value={grantUnits}
                    onChange={(e) => setGrantUnits(e.target.value)}
                    aria-label="Units"
                    placeholder="Units"
                    className="min-h-9 w-20 rounded-lg border border-slate-300 px-2 text-xs"
                  />
                  <input
                    type="number"
                    min={1}
                    max={365}
                    value={grantDays}
                    onChange={(e) => setGrantDays(e.target.value)}
                    aria-label="Days"
                    placeholder="Days"
                    className="min-h-9 w-20 rounded-lg border border-slate-300 px-2 text-xs"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busy || !grantWorkspaceId}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-[#6500D4] px-4 text-xs font-semibold text-white disabled:opacity-50"
                >
                  <AppIcon name="plus" size={13} /> Grant extension
                </button>
              </form>
            </article>

            <article className="rounded-2xl border border-slate-200 bg-white p-5">
              <h2 className="text-base font-bold">Active &amp; historical extension grants ({extensions.length})</h2>
              <div className="mt-3 space-y-2">
                {extensions.map((g) => (
                  <div key={g.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs">
                    <div>
                      <strong>{g.extension_key}</strong> (+{g.units}) · {workspaceNameMap.get(g.workspace_id) || g.workspace_id.slice(0, 8)} ·{" "}
                      <span>{g.scope_type}</span> ·{" "}
                      <span className={g.revoked_at ? "text-rose-700" : "text-emerald-700"}>
                        {g.revoked_at ? "Revoked" : `Active until ${new Date(g.expires_at).toLocaleDateString("en-GB")}`}
                      </span>
                    </div>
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
                {extensions.length === 0 && <p className="text-xs text-slate-500">No extension grants recorded yet.</p>}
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
                onChange={(e) => { setWsSearch(e.target.value); setWsPage(1); }}
                placeholder="Search workspace name, slug, or UUID..."
                className="min-h-9 flex-1 rounded-lg border border-slate-300 px-3 text-xs"
              />
              <button
                type="button"
                onClick={() => void loadWorkspaces()}
                className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-[#6500D4] px-4 text-xs font-semibold text-white"
              >
                <AppIcon name="search" size={13} /> Search
              </button>
            </div>
            <div className="flex items-center justify-between gap-3 text-xs text-slate-600">
              <span>{wsTotal === null ? "Results unavailable" : `${wsTotal} workspaces · Page ${wsPage}`}</span>
              <div className="flex gap-2">
                <button type="button" disabled={wsPage <= 1} onClick={() => setWsPage((p) => p - 1)} className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-medium disabled:opacity-40">Previous</button>
                <button type="button" disabled={wsTotal === null || wsPage * 25 >= wsTotal} onClick={() => setWsPage((p) => p + 1)} className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-medium disabled:opacity-40">Next</button>
              </div>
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
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-bold">{ws.name}</h3>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                          ws.subscription?.classification?.isVerifiedPaid
                            ? "bg-emerald-100 text-emerald-800"
                            : ws.subscription?.payment_status === "admin_granted"
                              ? "bg-amber-100 text-amber-900"
                              : "bg-slate-100 text-slate-700"
                        }`}
                      >
                        {ws.subscription?.classification?.displayBadge ??
                          `${ws.subscription?.plan_key ?? "free"} (${ws.subscription?.payment_status ?? "free"})`}
                      </span>
                    </div>
                    <p className="mt-1 font-mono text-slate-500">
                      {ws.id} · {ws.activeBrands ?? "Unavailable"} brands · {ws.subscription?.plan_key ?? "free"} ({ws.subscription?.payment_status ?? "free"})
                    </p>
                    {ws.usageSummary && (
                      <div className="mt-2 flex flex-wrap gap-2 text-[11px] text-slate-700">
                        <span className="rounded bg-slate-100 px-2 py-0.5">
                          Brands: {ws.usageSummary.usage.brands ?? "—"}/{ws.usageSummary.limits.brands ?? "—"}
                        </span>
                        <span className="rounded bg-slate-100 px-2 py-0.5">
                          Channels: {ws.usageSummary.usage.accounts ?? "—"}/{ws.usageSummary.limits.accounts ?? "—"}
                        </span>
                        <span className="rounded bg-slate-100 px-2 py-0.5">
                          Storage: {ws.usageSummary.usage.storage_mb ?? "—"} MiB/{ws.usageSummary.limits.storage_mb ?? "—"} MiB
                          {ws.usageSummary.storageThreshold.usedPct !== null ? ` (${ws.usageSummary.storageThreshold.usedPct}%)` : ""}
                        </span>
                        <span className="rounded bg-slate-100 px-2 py-0.5">
                          Posts: {ws.usageSummary.usage.publications ?? "—"}/{ws.usageSummary.limits.publications ?? "—"}
                        </span>
                        <span className="rounded bg-slate-100 px-2 py-0.5">
                          AI: {ws.usageSummary.usage.ai_actions ?? "—"}/{ws.usageSummary.limits.ai_actions ?? "—"}
                        </span>
                      </div>
                    )}
                    {ws.activeRestrictions.map((r) => (
                      <div key={r.id} className="mt-2 flex items-center gap-2 text-rose-800">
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

        {tab === "economics" && (
          <section className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950">
              <div>
                <strong>Estimated Cost Disclosure ({research?.costDisclosure.costSource ?? "estimated_model"}):</strong>{" "}
                {research?.costDisclosure.methodologyNote ??
                  "Unit economics are calculated from measured workspace storage/usage telemetry using published reference tariffs — provider invoices are NOT connected."}
              </div>
              <button
                type="button"
                onClick={() => void loadResearch()}
                className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-amber-400 bg-white px-3 font-semibold text-amber-950"
              >
                <AppIcon name="refresh-cw" size={13} /> Recalculate
              </button>
            </div>

            {research && (
              <>
                <article className="rounded-2xl border border-slate-200 bg-white p-5">
                  <h2 className="text-base font-bold">Infrastructure Economics &amp; Hybrid Storage Comparison</h2>
                  <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <div className="rounded-xl border border-slate-200 p-3">
                      <p className="text-xs text-slate-500">Stored media / allocated</p>
                      <strong className="mt-1 block text-lg text-[#1B3764]">
                        {fmtBytes(research.infrastructureEconomics.totalStoredBytes)}
                      </strong>
                      <small className="text-xs text-slate-600">
                        {research.infrastructureEconomics.utilizationPct}% of {research.infrastructureEconomics.totalAllocatedMb} MiB allocated
                      </small>
                    </div>
                    <div className="rounded-xl border border-slate-200 p-3">
                      <p className="text-xs text-slate-500">Monthly storage transfers</p>
                      <strong className="mt-1 block text-lg text-[#1B3764]">
                        {research.infrastructureEconomics.monthlyOperationCount} ops
                      </strong>
                      <small className="text-xs text-slate-600">
                        {research.infrastructureEconomics.monthlyUploads} uploads · {research.infrastructureEconomics.monthlyDownloads} reads · {fmtBytes(research.infrastructureEconomics.monthlyEgressBytes)} egress
                      </small>
                    </div>
                    <div className="rounded-xl border border-slate-200 p-3">
                      <p className="text-xs text-slate-500">AI actions &amp; Cache hit</p>
                      <strong className="mt-1 block text-lg text-[#1B3764]">
                        {research.infrastructureEconomics.aiActionsConsumedThisMonth} AI runs
                      </strong>
                      <small className="text-xs text-slate-600">
                        Cache hit:{" "}
                        {research.infrastructureEconomics.cacheTelemetry.cacheHitPct === null
                          ? "Not measured"
                          : `${research.infrastructureEconomics.cacheTelemetry.cacheHitPct}%`}
                      </small>
                    </div>
                    <div className="rounded-xl border border-slate-200 p-3">
                      <p className="text-xs text-slate-500">Estimated cost-to-serve</p>
                      <strong className="mt-1 block text-lg text-[#1B3764]">
                        ${research.infrastructureEconomics.avgEstimatedCostPerCustomerUsd.toFixed(2)}/org/mo
                      </strong>
                      <small className="text-xs text-slate-600">
                        Supabase est ${research.infrastructureEconomics.hybridStorageComparison.supabaseEstimatedUsd.toFixed(2)} vs R2 est $
                        {research.infrastructureEconomics.hybridStorageComparison.r2EstimatedUsd.toFixed(2)}
                      </small>
                    </div>
                  </div>
                </article>

                <article className="rounded-2xl border border-slate-200 bg-white p-5">
                  <h2 className="text-base font-bold">Top Workspaces by Storage &amp; Estimated Cost</h2>
                  <div className="mt-3 overflow-x-auto">
                    <table className="w-full min-w-[600px] text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 text-slate-500">
                          <th className="py-2 pr-3">Workspace</th>
                          <th className="py-2 pr-3">Plan / Access</th>
                          <th className="py-2 pr-3">Stored</th>
                          <th className="py-2 pr-3">Uploads / Reads</th>
                          <th className="py-2 pr-3">AI runs</th>
                          <th className="py-2">Est. USD/mo</th>
                        </tr>
                      </thead>
                      <tbody>
                        {research.infrastructureEconomics.topWorkspaces.map((w) => (
                          <tr key={w.workspaceId} className="border-b border-slate-100">
                            <td className="py-2 pr-3 font-semibold">{w.name}{w.isInternal ? " (internal)" : ""}</td>
                            <td className="py-2 pr-3">{w.planKey} · {w.accessClassification}</td>
                            <td className="py-2 pr-3">{fmtBytes(w.storedBytes)}</td>
                            <td className="py-2 pr-3">{w.monthlyUploads} / {w.monthlyDownloads}</td>
                            <td className="py-2 pr-3">{w.aiActionsUsed}</td>
                            <td className="py-2 font-mono">${w.estimatedMonthlyCostUsd.toFixed(2)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </article>
              </>
            )}
          </section>
        )}

        {tab === "validation" && (
          <section className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-4 text-xs text-slate-700">
              <div>
                <strong>Real Customer Cohorts Only:</strong> Activation and retention exclude synthetic &amp; internal test orgs.
              </div>
              <button
                type="button"
                onClick={() => void loadResearch()}
                className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 font-semibold text-slate-800"
              >
                <AppIcon name="refresh-cw" size={13} /> Refresh metrics
              </button>
            </div>

            {research && (
              <article className="rounded-2xl border border-slate-200 bg-white p-5">
                <h2 className="text-base font-bold">Business Validation &amp; Retention Cohorts</h2>
                <p className="mt-1 text-xs text-slate-600">
                  Strict activation requires an active brand plus real content, lead, or completed workflow — signups and{" "}
                  <strong>{research.businessValidation.internalTestOrgsExcluded} internal/synthetic org(s)</strong> are excluded.
                </p>
                <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="rounded-xl border border-slate-200 p-3">
                    <p className="text-xs text-slate-500">Activated customer orgs</p>
                    <strong className="mt-1 block text-lg text-[#1B3764]">
                      {research.businessValidation.activatedRealOrgs} / {research.businessValidation.registeredRealOrgs}
                    </strong>
                    <small className="text-xs text-slate-600">
                      {research.businessValidation.activationRatePct}% activation · {research.businessValidation.internalTestOrgsExcluded} internal excluded
                    </small>
                  </div>
                  <div className="rounded-xl border border-slate-200 p-3">
                    <p className="text-xs text-slate-500">Meaningful workflows &amp; TTFV</p>
                    <strong className="mt-1 block text-lg text-[#1B3764]">
                      {research.businessValidation.meaningfulWorkflowsCompleted}
                    </strong>
                    <small className="text-xs text-slate-600">
                      Median TTFV: {research.businessValidation.medianTimeToFirstValueHours === null ? "No first-value events yet" : `${research.businessValidation.medianTimeToFirstValueHours} hrs`}
                    </small>
                  </div>
                  <div className="rounded-xl border border-slate-200 p-3">
                    <p className="text-xs text-slate-500">Customer outcomes &amp; CSAT</p>
                    <strong className="mt-1 block text-lg text-[#1B3764]">
                      {research.businessValidation.customerOutcomes.recordedOutcomesCount} outcomes
                    </strong>
                    <small className="text-xs text-slate-600">
                      Avg CSAT: {research.businessValidation.customerOutcomes.avgCsat ?? "—"} ({research.businessValidation.customerOutcomes.csatCount} rated)
                    </small>
                  </div>
                  <div className="rounded-xl border border-slate-200 p-3">
                    <p className="text-xs text-slate-500">CSE recommendations &amp; Support</p>
                    <strong className="mt-1 block text-lg text-[#1B3764]">
                      {research.businessValidation.recommendationEffectiveness.adoptionRatePct === null
                        ? "No CSE events"
                        : `${research.businessValidation.recommendationEffectiveness.adoptionRatePct}% adopted`}
                    </strong>
                    <small className="text-xs text-slate-600">
                      Support/active org: {research.businessValidation.supportRequirementsPerActiveOrg ?? "—"}
                    </small>
                  </div>
                </div>

                <div className="mt-4 grid gap-3 sm:grid-cols-3">
                  {research.businessValidation.retentionCohorts.map((c) => (
                    <div key={c.days} className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
                      <strong>{c.days}-day retention cohort</strong>
                      <p className="mt-1 text-slate-700">
                        {c.status === "insufficient_cohort_age"
                          ? "Insufficient cohort age (no org >= " + c.days + " days old yet)"
                          : `${c.ratePct}% (${c.retainedOrgs}/${c.eligibleOrgs} active orgs)`}
                      </p>
                    </div>
                  ))}
                </div>
              </article>
            )}
          </section>
        )}

        {tab === "backups" && (
          <section className="space-y-4">
            <article className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
              <h2 className="text-base font-bold">Media Backup Manifests &amp; Isolated Recovery Verification</h2>
              <p className="text-xs text-slate-600">
                Verification drills write and read back an isolated synthetic payload inside staging storage to confirm checksum integrity without modifying customer media objects.
              </p>
              <div className="grid gap-2 sm:grid-cols-2">
                <select
                  aria-label="Target workspace"
                  value={backupWsId}
                  onChange={(e) => setBackupWsId(e.target.value)}
                  className="min-h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs"
                >
                  {workspaces.map((ws) => (
                    <option key={ws.id} value={ws.id}>
                      {ws.name} ({ws.id.slice(0, 8)})
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={backupReason}
                  onChange={(e) => setBackupReason(e.target.value)}
                  placeholder="Required audit reason for backup manifest or isolated drill"
                  className="min-h-9 rounded-lg border border-slate-300 px-3 text-xs"
                />
              </div>
              <label className="flex items-center gap-2 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={backupConfirm}
                  onChange={(e) => setBackupConfirm(e.target.checked)}
                />
                I confirm this operation is for authorized recovery verification and will be permanently logged.
              </label>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={busy || !backupWsId || !backupConfirm}
                  onClick={() => void runBackupAction("snapshot_manifest")}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[#1B3764] bg-white px-4 text-xs font-semibold text-[#1B3764] disabled:opacity-40"
                >
                  <AppIcon name="archive" size={13} /> Record read-only manifest
                </button>
                <button
                  type="button"
                  disabled={busy || !backupWsId || !backupConfirm}
                  onClick={() => void runBackupAction("verify_isolated_recovery")}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-[#6500D4] px-4 text-xs font-semibold text-white disabled:opacity-40"
                >
                  <AppIcon name="shield" size={13} /> Run isolated recovery check
                </button>
              </div>
            </article>

            <article className="rounded-2xl border border-slate-200 bg-white p-5">
              <h3 className="text-sm font-bold">Backup &amp; Recovery History</h3>
              <div className="mt-3 space-y-2 text-xs">
                {manifests.map((m) => (
                  <div key={m.id} className="rounded-xl border border-slate-200 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <strong>
                        {m.backup_target} · {m.status.toUpperCase()}
                      </strong>
                      <span className="font-mono text-slate-500">
                        SHA-256 {m.sha256_manifest_digest.slice(0, 16)}...
                      </span>
                    </div>
                    <p className="mt-1 text-slate-600">
                      {m.asset_count} objects · {fmtBytes(m.total_bytes)} · {m.is_synthetic ? "Isolated synthetic test" : "Read-only customer inventory"}
                    </p>
                    {m.notes && <p className="mt-1 text-slate-500">{m.notes}</p>}
                  </div>
                ))}
                {manifests.length === 0 && <p className="text-slate-500">No backup manifests or drills recorded yet.</p>}
              </div>
            </article>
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
                    className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg bg-[#6500D4] px-4 text-xs font-semibold text-white"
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
