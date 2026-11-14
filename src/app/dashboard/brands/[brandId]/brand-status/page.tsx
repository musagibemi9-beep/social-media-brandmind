import Link from "next/link";
import { notFound } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { listMyWorkspacesAndBrands } from "@/lib/workspaces/workspace-service";
import { evaluateWorkerHeartbeats, type WorkerHeartbeatRow } from "@/lib/operations/health";
import { listOpenOperationalEvents } from "@/lib/operations/monitoring";
import { inferAnalyticsPermissionState } from "@/lib/social/social-scopes";

function formatAge(value: string | null) {
  if (!value) return "Never";
  const ms = Date.now() - new Date(value).getTime();
  if (!Number.isFinite(ms) || ms < 0) return "Just now";
  const minutes = Math.floor(ms / 60000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

function toneForStatus(status: string) {
  if (status === "ok" || status === "connected" || status === "ready" || status === "resolved") {
    return "border-emerald-400/20 bg-emerald-400/[0.08] text-emerald-200";
  }
  if (status === "warning" || status === "permission_required" || status === "unsupported" || status === "unchecked") {
    return "border-amber-400/20 bg-amber-400/[0.08] text-amber-200";
  }
  return "border-rose-400/20 bg-rose-400/[0.08] text-rose-200";
}

export default async function BrandStatusPage({
  params,
}: {
  params: Promise<{ brandId: string }>;
}) {
  const { brandId } = await params;
  const workspaces = await listMyWorkspacesAndBrands();
  const workspace = workspaces.find((item) => item.brands?.some((brand) => brand.id === brandId));
  const brand = workspace?.brands?.find((item) => item.id === brandId);
  if (!workspace || !brand) notFound();

  const admin = createAdminClient();
  const [
    { data: accounts, error: accountsError },
    { data: contentItems, error: contentError },
    { data: heartbeats, error: heartbeatError },
    incidents,
  ] = await Promise.all([
    admin
      .from("social_accounts")
      .select("id,platform,account_name,username,status,last_error,token_expires_at,scopes,metadata,updated_at")
      .eq("brand_id", brandId)
      .order("platform"),
    admin
      .from("content_items")
      .select("id,status")
      .eq("brand_id", brandId),
    admin
      .from("operational_heartbeats")
      .select("worker_key,status,last_started_at,last_succeeded_at,last_failed_at,last_error,last_duration_ms,metadata,updated_at")
      .order("worker_key"),
    listOpenOperationalEvents({ brandIds: [brandId], limit: 30 }),
  ]);

  if (accountsError) throw new Error(accountsError.message);
  if (contentError) throw new Error(contentError.message);
  if (heartbeatError) throw new Error(heartbeatError.message);

  const contentIds = (contentItems ?? []).map((item) => item.id);
  const { data: targets, error: targetsError } = contentIds.length
    ? await admin
        .from("content_targets")
        .select("id,social_account_id,status,last_error,updated_at")
        .in("content_id", contentIds)
        .in("status", ["failed", "publishing"])
        .order("updated_at", { ascending: false })
        .limit(30)
    : { data: [], error: null };
  if (targetsError) throw new Error(targetsError.message);

  const workers = evaluateWorkerHeartbeats((heartbeats ?? []) as WorkerHeartbeatRow[]);
  const unhealthyWorkers = workers.filter((worker) => !worker.ok);
  const activeAccounts = (accounts ?? []).filter((account) => {
    const metadata = account.metadata && typeof account.metadata === "object" && !Array.isArray(account.metadata)
      ? account.metadata as Record<string, unknown>
      : null;
    return account.status !== "disconnected" && metadata?.brandmindArchived !== true;
  });

  const unhealthyAccounts = activeAccounts.filter((account) => {
    const health = account.metadata && typeof account.metadata === "object" && !Array.isArray(account.metadata)
      ? (account.metadata as Record<string, unknown>).analyticsHealth
      : null;
    const inferredAnalytics = inferAnalyticsPermissionState(account.platform, account.scopes);
    const analyticsStatus = health && typeof health === "object" && !Array.isArray(health)
      ? String((health as Record<string, unknown>).status ?? inferredAnalytics.status)
      : inferredAnalytics.status;
    return ["expired", "error", "revoked"].includes(account.status) ||
      ["permission_required", "error"].includes(analyticsStatus);
  });

  const activeAccountIds = new Set(activeAccounts.map((account) => account.id));
  const activeTargets = (targets ?? []).filter((target) => activeAccountIds.has(target.social_account_id));

  const critical = incidents.filter((item) => item.severity === "critical").length;
  const errors = incidents.filter((item) => item.severity === "error").length;
  const overallHealthy =
    critical === 0 &&
    errors === 0 &&
    unhealthyWorkers.length === 0 &&
    unhealthyAccounts.length === 0 &&
    activeTargets.length === 0;

  return (
    <main className="bm-brand-detail-page min-h-[calc(100vh-4.25rem)] bg-[radial-gradient(circle_at_78%_0%,rgba(124,58,237,.14),transparent_30rem),radial-gradient(circle_at_10%_20%,rgba(34,211,238,.05),transparent_25rem)] px-4 py-8 text-white sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <Link href={`/dashboard/brands/${brandId}`} className="text-xs font-semibold text-white/35 transition hover:text-white/70">
            ← Back to brand
          </Link>
          <span className={`rounded-full border px-3 py-1 text-[10px] font-bold uppercase tracking-[0.15em] ${overallHealthy ? toneForStatus("ok") : toneForStatus("error")}`}>
            {overallHealthy ? "Operational" : "Needs attention"}
          </span>
        </div>

        <section className="rounded-[28px] border border-white/[0.08] bg-[linear-gradient(135deg,rgba(124,58,237,.16),rgba(255,255,255,.025)_52%,rgba(34,211,238,.06))] p-6 shadow-[0_26px_80px_rgba(0,0,0,.18)] sm:p-8">
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-violet-200/45">Production status</p>
          <h1 className="mt-3 text-3xl font-semibold tracking-[-0.04em]">{brand.name}</h1>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-white/45">
            Live account health, publishing failures, worker freshness and operational incidents for this brand.
          </p>
        </section>

        <section className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Metric label="Connected accounts" value={activeAccounts.filter((item) => item.status === "connected").length} detail={`${activeAccounts.length} active destinations`} />
          <Metric label="Account issues" value={unhealthyAccounts.length} detail={unhealthyAccounts.length ? "Reconnect or review permissions" : "No account action required"} />
          <Metric label="Publishing issues" value={activeTargets.length} detail={activeTargets.length ? "Failed or currently stuck" : "Queue is clear"} />
          <Metric label="Open incidents" value={incidents.length} detail={critical ? `${critical} critical` : errors ? `${errors} errors` : "No critical incidents"} />
        </section>

        <section className="mt-6 grid gap-6 lg:grid-cols-2">
          <StatusPanel title="Worker health" subtitle="Production schedulers and background processors">
            <div className="space-y-3">
              {workers.map((worker) => (
                <div key={worker.key} className="flex items-start justify-between gap-4 rounded-2xl border border-white/[0.07] bg-black/10 px-4 py-3">
                  <div>
                    <p className="text-sm font-semibold text-white/75">{worker.key}</p>
                    <p className="mt-1 text-xs text-white/35">Last success: {formatAge(worker.lastSucceededAt)}</p>
                  </div>
                  <span className={`rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider ${toneForStatus(worker.status)}`}>
                    {worker.status}
                  </span>
                </div>
              ))}
            </div>
          </StatusPanel>

          <StatusPanel title="Connected accounts" subtitle="Provider authorization and analytics health">
            <div className="space-y-3">
              {activeAccounts.length ? activeAccounts.map((account) => {
                const health = account.metadata && typeof account.metadata === "object" && !Array.isArray(account.metadata)
                  ? (account.metadata as Record<string, unknown>).analyticsHealth
                  : null;
                const analytics = health && typeof health === "object" && !Array.isArray(health)
                  ? health as Record<string, unknown>
                  : null;
                const inferredAnalytics = inferAnalyticsPermissionState(account.platform, account.scopes);
                const analyticsStatus = typeof analytics?.status === "string" ? analytics.status : inferredAnalytics.status;
                const analyticsMessage = typeof analytics?.message === "string" ? analytics.message : inferredAnalytics.message;
                const badConnection = ["expired", "error", "revoked"].includes(account.status);
                const status = badConnection ? account.status : analyticsStatus === "permission_required" || analyticsStatus === "error" ? analyticsStatus : account.status;
                return (
                  <div key={account.id} className="rounded-2xl border border-white/[0.07] bg-black/10 px-4 py-3">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <p className="text-sm font-semibold text-white/75">{account.account_name || account.username || account.platform}</p>
                        <p className="mt-1 text-xs uppercase tracking-wider text-white/30">{account.platform}</p>
                      </div>
                      <span className={`rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider ${toneForStatus(status)}`}>
                        {status.replaceAll("_", " ")}
                      </span>
                    </div>
                    {badConnection && account.last_error ? <p className="mt-2 text-xs leading-5 text-rose-200/60">{account.last_error}</p> : null}
                    {!badConnection && analyticsStatus === "permission_required" && analyticsMessage
                      ? <p className="mt-2 text-xs leading-5 text-amber-200/60">{analyticsMessage.slice(0, 240)}</p>
                      : null}
                    {badConnection ? (
                      <Link href={`/dashboard/brands/${brandId}/social-accounts`} className="mt-3 inline-flex text-xs font-semibold text-violet-200/70 hover:text-violet-100">
                        Reconnect account →
                      </Link>
                    ) : null}
                  </div>
                );
              }) : <EmptyState text="No social accounts connected yet." />}
            </div>
          </StatusPanel>
        </section>

        <section className="mt-6 grid gap-6 lg:grid-cols-[1.15fr_.85fr]">
          <StatusPanel title="Open incidents" subtitle="Deduplicated operational issues recorded by BrandMind">
            <div className="space-y-3">
              {incidents.length ? incidents.map((incident) => (
                <div key={incident.id} className="rounded-2xl border border-white/[0.07] bg-black/10 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <span className={`rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider ${toneForStatus(incident.severity === "warning" ? "warning" : "error")}`}>
                        {incident.severity}
                      </span>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-white/25">{incident.category}</span>
                    </div>
                    <span className="text-[10px] text-white/25">{formatAge(incident.last_seen_at)}</span>
                  </div>
                  <p className="mt-3 text-sm leading-6 text-white/65">{incident.summary}</p>
                  <p className="mt-2 text-[11px] text-white/25">Seen {incident.occurrences} time{incident.occurrences === 1 ? "" : "s"}</p>
                </div>
              )) : <EmptyState text="No open incidents for this brand." />}
            </div>
          </StatusPanel>

          <StatusPanel title="Publishing recovery" subtitle="Failed or in-progress destinations">
            <div className="space-y-3">
              {activeTargets.length ? activeTargets.map((target) => (
                <div key={target.id} className="rounded-2xl border border-white/[0.07] bg-black/10 p-4">
                  <div className="flex items-center justify-between gap-4">
                    <p className="text-sm font-semibold text-white/70">Destination {target.id.slice(0, 8)}</p>
                    <span className={`rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider ${toneForStatus(target.status)}`}>
                      {target.status}
                    </span>
                  </div>
                  {target.last_error ? <p className="mt-2 text-xs leading-5 text-white/40">{target.last_error}</p> : null}
                  <p className="mt-2 text-[10px] text-white/25">Updated {formatAge(target.updated_at)}</p>
                </div>
              )) : <EmptyState text="No failed or stuck publishing destinations." />}
            </div>
          </StatusPanel>
        </section>
      </div>
    </main>
  );
}

function Metric({ label, value, detail }: { label: string; value: number; detail: string }) {
  return (
    <div className="rounded-[22px] border border-white/[0.08] bg-white/[0.025] p-5 shadow-[0_18px_50px_rgba(0,0,0,.12)]">
      <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-white/30">{label}</p>
      <p className="mt-2 text-3xl font-semibold tracking-tight text-white/90">{value}</p>
      <p className="mt-2 text-xs leading-5 text-white/35">{detail}</p>
    </div>
  );
}

function StatusPanel({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  return (
    <section className="rounded-[24px] border border-white/[0.08] bg-white/[0.025] p-5 shadow-[0_20px_60px_rgba(0,0,0,.13)] sm:p-6">
      <h2 className="text-lg font-semibold">{title}</h2>
      <p className="mt-1 text-xs leading-5 text-white/35">{subtitle}</p>
      <div className="mt-5">{children}</div>
    </section>
  );
}

function EmptyState({ text }: { text: string }) {
  return <div className="rounded-2xl border border-dashed border-white/[0.08] px-4 py-6 text-center text-xs text-white/30">{text}</div>;
}
