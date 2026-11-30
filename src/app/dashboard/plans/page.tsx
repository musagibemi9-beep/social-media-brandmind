import Link from "next/link";
import AppIcon from "@/components/app-icon";
import RequestUpgrade from "./request-upgrade";
import BillingInquiryForm from "./billing-inquiry-form";
import { createClient } from "@/lib/supabase/server";
import { getActiveWorkspace, listMyWorkspacesAndBrands } from "@/lib/workspaces/workspace-service";
import { getWorkspaceUsageSummary } from "@/lib/billing/workspace-usage";
import { OFFERS, CORE_MODULES, EXTENSION_CATEGORIES, STORAGE_PACKAGES } from "@/lib/billing/arstarcom-offers";

function size(bytes: number | null | undefined): string {
  if (bytes == null || !Number.isFinite(bytes)) return "Unavailable";
  const mb = bytes / (1024 * 1024);
  return mb >= 1024 ? `${Number((mb / 1024).toFixed(2))} GB` : `${Number(mb.toFixed(2))} MB`;
}

const primary = "inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-[#6500D4] px-4 py-2 text-sm font-semibold text-white hover:bg-[#5200AA]";
const secondary = "inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-[#0F52BA]";
const panel = "min-w-0 rounded-xl border border-slate-200 bg-white p-4 sm:p-5";
const tabs = [
  { key: "overview", label: "Overview", icon: "layout-grid" },
  { key: "plans", label: "Change plan", icon: "trending-up" },
  { key: "storage", label: "Storage", icon: "hard-drive" },
  { key: "addons", label: "Add-ons", icon: "package" },
  { key: "billing", label: "Billing", icon: "credit-card" },
] as const;

const ADDON_REQUEST_MAP: Record<string, { requestKey: string; units: number; unitLabel: string }> = {
  Brands: { requestKey: "ext_brands", units: 2, unitLabel: "+2 brands" },
  "Social accounts": { requestKey: "ext_social_accounts", units: 5, unitLabel: "+5 social accounts" },
  Publications: { requestKey: "ext_publications", units: 150, unitLabel: "+150 posts/mo" },
  "Team members": { requestKey: "ext_team_members", units: 3, unitLabel: "+3 team members" },
  "AI actions": { requestKey: "ext_ai_actions", units: 200, unitLabel: "+200 AI actions" },
  Campaigns: { requestKey: "ext_campaigns", units: 5, unitLabel: "+5 campaigns" },
  "Recurring workflows": { requestKey: "ext_recurring_workflows", units: 5, unitLabel: "Enable recurring workflows" },
  "Bulk design": { requestKey: "ext_bulk_design", units: 1, unitLabel: "Enable bulk design" },
  "CRM automation": { requestKey: "ext_crm", units: 1, unitLabel: "Enable CRM automation" },
  "Conversion analytics": { requestKey: "ext_conversion_analytics", units: 1, unitLabel: "Enable conversion analytics" },
};

const STAGE_LABEL: Record<string, string> = {
  submitted: "Submitted",
  under_review: "Under review",
  approved: "Approved",
  fulfilled: "Fulfilled",
  rejected: "Declined",
  cancelled: "Closed",
};

export default async function PlansPage({ searchParams }: { searchParams: Promise<{ tab?: string; pack?: string }> }) {
  const params = await searchParams;
  const activeTab = tabs.find((t) => t.key === params.tab)?.key ?? "overview";
  const selectedPack = STORAGE_PACKAGES.find((p) => p.key === params.pack);
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub) return <div className="p-6">Sign in to view your subscription.</div>;
  const workspace = await getActiveWorkspace(await listMyWorkspacesAndBrands());
  const summary = workspace ? await getWorkspaceUsageSummary(workspace.id) : null;
  const planName = summary?.planLabel ?? "Unavailable";
  const planVerified = Boolean(summary && summary.planLabel !== "Unavailable");
  const planKey = planVerified ? summary?.planKey : null;
  const validPlanKey: "free" | "pro" | "plus" | "custom" =
    planKey === "pro" || planKey === "plus" || planKey === "custom" ? planKey : "free";
  const storageUsed = summary?.storageBytes ?? null;
  const storageLimit = summary?.storageThreshold.limitBytes ?? null;
  const remaining = storageUsed != null && storageLimit != null ? Math.max(0, storageLimit - storageUsed) : null;
  const storagePct = storageUsed != null && storageLimit != null && storageLimit > 0 ? Math.min(100, Math.round((storageUsed / storageLimit) * 100)) : null;
  const metrics = [
    { key: "brands", label: "Brands", icon: "layers" },
    { key: "accounts", label: "Social accounts", icon: "share-2" },
    { key: "publications", label: "Monthly posts", icon: "calendar" },
    { key: "ai_actions", label: "AI actions", icon: "sparkles" },
    { key: "seats", label: "Team members", icon: "users" },
    { key: "reports", label: "Reports", icon: "bar-chart-3" },
  ] as const;
  const href = (tab: string) => "/dashboard/plans?tab=" + tab;
  const statusLabel = !planVerified ? "Could not verify plan" : summary?.accessClassification.displayBadge;
  const { data: requestRows, error: requestError } = workspace
    ? await supabase
        .from("brandmind_upgrade_requests")
        .select("id,plan_key,current_plan_key,request_type,request_key,requested_units,progress_stage,review_note,status,created_at")
        .eq("workspace_id", workspace.id)
        .eq("user_id", claims.claims.sub)
        .order("created_at", { ascending: false })
        .limit(30)
    : { data: null, error: null };
  const pendingRows = (requestRows ?? []).filter((r) => r.status === "pending");
  const pendingCount = pendingRows.length;
  const pendingKeys = new Set(pendingRows.map((r) => `${r.request_type}:${r.request_key || r.plan_key}`));

  const storageCard = (
    <section className={panel} aria-label="Storage usage">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-base font-bold"><AppIcon name="hard-drive" size={18} /> Storage</h2>
        <Link href={href("storage")} className={secondary}>Add storage</Link>
      </div>
      <div className="mt-3 text-2xl font-bold">{size(storageUsed)} <span className="text-sm font-medium text-slate-600">/ {size(storageLimit)}</span></div>
      {storagePct !== null ? (
        <><div className="mt-3 h-3 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-label="Storage used" aria-valuenow={storagePct} aria-valuemin={0} aria-valuemax={100}><div className={`h-full rounded-full ${storagePct >= 95 ? "bg-amber-600" : "bg-[#6500D4]"}`} style={{ width: storagePct + "%" }} /></div>
        <div className="mt-2 flex justify-between gap-2 text-sm"><span>{storagePct}% used</span><strong>{size(remaining)} available</strong></div></>
      ) : <p className="mt-2 text-sm text-slate-600">Storage remaining is temporarily unavailable.</p>}
      {summary?.storageThreshold.nonDestructiveNotice && <p role="status" className="mt-2 rounded-lg bg-amber-50 p-2 text-xs text-slate-700">Your existing files are safe. Add capacity or manage your files.</p>}
    </section>
  );

  return (
    <div className="ar-plans-compact w-full min-w-0 min-h-screen px-4 py-5 sm:px-6">
      <div className="mx-auto w-full min-w-0 max-w-6xl space-y-4">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-xl font-bold tracking-tight">Subscription &amp; billing</h1>
          <Link href={href("plans")} className={primary}><AppIcon name="trending-up" size={16} /> Upgrade plan</Link>
        </header>
        <nav aria-label="Billing sections" className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
          {tabs.map((tab) => <Link key={tab.key} href={href(tab.key)} aria-current={activeTab === tab.key ? "page" : undefined} className={`inline-flex min-h-10 items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold ${activeTab === tab.key ? "bg-[#6500D4] text-white" : "border border-slate-200 text-slate-700"}`}><AppIcon name={tab.icon} size={15} />{tab.label}{tab.key === "billing" && pendingCount > 0 ? <span className={`rounded-full px-1.5 py-0.5 text-[11px] font-bold ${activeTab === "billing" ? "bg-white/20 text-white" : "bg-violet-100 text-[#6500D4]"}`}>{pendingCount}</span> : null}</Link>)}
        </nav>
        {(!summary || summary.degraded) && <div role="alert" className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-slate-900">Some usage data is unavailable{summary?.unavailableMetrics?.length ? ` (${summary.unavailableMetrics.join(", ")})` : ""}. <Link href={href("billing")} className="font-semibold underline">Get help</Link></div>}
        {activeTab === "overview" && <>
          <div className="grid gap-3 lg:grid-cols-2">
            <section className={panel} aria-label="Current plan">
              <div className="flex items-center justify-between gap-2"><h2 className="text-sm font-semibold text-slate-600">Your current plan</h2><AppIcon name="credit-card" size={20} /></div>
              <p className="mt-2 text-3xl font-bold">{planName}</p>
              <p className="mt-1 text-sm text-slate-600">{statusLabel}</p>
              <p className="mt-2 text-sm font-medium">{planVerified && summary?.accessClassification.isVerifiedPaid ? "Verified subscription" : planVerified ? "No active paid subscription" : "Payment status unavailable"}</p>
              <Link href={href("plans")} className={`${primary} mt-4`}>Compare plans</Link>
            </section>
            {storageCard}
          </div>
          <section className={panel} aria-label="Plan usage">
            <div className="flex items-center justify-between gap-2"><h2 className="text-base font-bold">Your usage</h2><Link href={href("addons")} className="text-sm font-semibold text-[#0F52BA]">Add capacity</Link></div>
            <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-3">
              {metrics.map((metric) => {
                const used = summary?.usage[metric.key] ?? null;
                const limit = summary?.limits[metric.key] ?? null;
                const known = !!summary && !summary.unavailableMetrics.includes(metric.key);
                const pct = known && used != null && limit != null && limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : null;
                return <article key={metric.key} className="rounded-lg border border-slate-200 p-3"><div className="flex items-center gap-2 text-sm"><AppIcon name={metric.icon} size={15} />{metric.label}</div><div className="mt-2 text-lg font-bold">{known && used != null ? used.toLocaleString() : "Unavailable"}{known && limit != null && <span className="text-xs font-medium text-slate-600"> / {limit.toLocaleString()}</span>}</div>{pct !== null && <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-label={metric.label} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}><div className="h-full rounded-full bg-[#6500D4]" style={{ width: pct + "%" }} /></div>}{known && used != null && limit === null && <small className="text-slate-600">No configured limit</small>}</article>;
              })}
            </div>
          </section>
          <div className="grid gap-2 sm:grid-cols-3">
            <Link href={href("addons")} className={secondary}><AppIcon name="package" size={16} /> Manage add-ons</Link>
            <Link href={href("billing")} className={secondary}><AppIcon name="credit-card" size={16} /> Billing history</Link>
            <Link href="/support" className={secondary}><AppIcon name="help-circle" size={16} /> Get support</Link>
          </div>
        </>}
        {activeTab === "plans" && <>
          <section className={panel}><div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-base font-bold">Choose a plan</h2><span className="text-sm">Current: {planName}</span></div><p className="mt-1 text-xs text-slate-600">Proposed prices. Requests do not overwrite standalone storage or add-on requests; no payment is taken.</p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{OFFERS.map((p) => { const reqType = p.key === "custom" ? "custom_plan" : "upgrade"; const isPending = pendingKeys.has(`${reqType}:${p.key}`); return <article key={p.key} className={`flex flex-col rounded-xl border p-4 ${planKey === p.key ? "border-[#6500D4] ring-1 ring-[#6500D4]" : "border-slate-200"}`}><div className="flex items-center justify-between gap-2"><h3 className="text-base font-bold">{p.name}</h3>{isPending && <span className="rounded-full bg-violet-50 px-2 py-0.5 text-[11px] font-semibold text-[#6500D4]">Pending review</span>}</div><p className="text-xs text-slate-600">{p.purpose}</p><p className="mt-3 text-2xl font-bold">{p.monthlyCents === null ? "By agreement" : "$" + (p.monthlyCents / 100).toFixed(2)}</p><p className="text-xs text-slate-500">{p.monthlyCents === null ? "custom terms" : "per month"}</p><div className="my-3 space-y-1.5 text-sm"><p>{p.brands ?? "Custom"} brands</p><p>{p.accountsPerBrand === null ? (p.key === "plus" ? "Unlimited accounts / brand" : "Custom accounts") : `${p.accountsPerBrand} accounts / brand`}</p><p>{p.storageMB === null ? "Custom storage" : size(p.storageMB * 1024 * 1024) + " storage"}</p>{p.allowances ? <><p>{p.allowances.publications.toLocaleString()} monthly posts</p><p>{p.allowances.aiActions.toLocaleString()} cloud AI actions</p><p>{p.allowances.reports} report runs{p.allowances.campaigns > 0 ? ` · ${p.allowances.campaigns} campaigns` : ""}</p></> : <p>Custom campaigns, workflows &amp; CRM extensions</p>}</div><div className="mt-auto">{planKey === p.key ? <span className="block rounded-lg border border-[#6500D4] p-2 text-center text-sm font-bold text-[#6500D4]">Current plan</span> : workspace && (p.key === "pro" || p.key === "plus" || p.key === "custom") ? <RequestUpgrade workspaceId={workspace.id} planKey={p.key} requestType={reqType} requestKey={p.key} label={isPending ? `Update ${p.name} request` : undefined} /> : <Link href={href("billing")} className={secondary}>Ask billing</Link>}</div></article>; })}</div>
          </section>
          <details className={panel}><summary className="cursor-pointer font-semibold">Compare included tools</summary><div className="mt-3 overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr><th>Tool</th><th>Free core</th><th>Optional</th></tr></thead><tbody>{CORE_MODULES.map((m) => <tr key={m.name} className="border-t border-slate-200"><th className="p-2">{m.name}</th><td className="p-2">{m.included}</td><td className="p-2">{m.extra}</td></tr>)}</tbody></table></div></details>
        </>}
        {activeTab === "storage" && <>
          {storageCard}
          <section className={panel}><h2 className="text-base font-bold">Independent storage packages</h2><p className="mt-1 text-xs text-slate-600">Keep your current <strong>{planName}</strong> plan unchanged while requesting extra media storage. Research prices only; checkout is not active.</p><div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{STORAGE_PACKAGES.map((p) => { const isPending = pendingKeys.has(`storage_package:${p.key}`); return <article key={p.key} className="flex flex-col rounded-lg border border-slate-200 p-3.5"><div className="flex items-center justify-between gap-2"><h3 className="text-lg font-bold">{p.storageGiB} GB</h3>{isPending && <span className="rounded-full bg-violet-50 px-2 py-0.5 text-[11px] font-semibold text-[#6500D4]">Pending review</span>}</div><p className="text-sm text-slate-600">${(p.researchMonthlyUsdCents / 100).toFixed(2)}/mo proposed</p><p className="mt-1 text-xs text-slate-500">Retains current {planName} plan</p>{workspace ? <RequestUpgrade workspaceId={workspace.id} planKey={validPlanKey} requestType="storage_package" requestKey={p.key} requestedUnits={p.storageMiB} notes={`Standalone ${p.storageGiB} GB storage request retaining ${planName} plan.`} label={isPending ? `Update ${p.storageGiB} GB request` : `Request ${p.storageGiB} GB pack`} variant={selectedPack?.key === p.key ? "primary" : "secondary"} /> : <Link href={href("billing")} className={`${secondary} mt-3 w-full`}>Ask billing</Link>}</article>; })}</div></section>
          {workspace && <section className={panel}><h2 className="text-base font-bold">Custom storage inquiry</h2><BillingInquiryForm key={selectedPack?.key ?? "custom-storage"} workspaceId={workspace.id} initialCategory="other" initialSummary={selectedPack ? `Storage request: ${selectedPack.storageGiB} GB additional capacity, retaining current plan. No payment requested.` : "Storage capacity inquiry"} /></section>}
        </>}
        {activeTab === "addons" && <>
          <section className={panel}><h2 className="text-base font-bold">Active add-ons</h2>{!summary || summary.degraded ? <p className="mt-2 text-sm">Some entitlement details may be unavailable.</p> : summary.activeExtensions.length === 0 ? <p className="mt-2 text-sm">No active add-ons.</p> : null}{summary?.activeExtensions.map((g) => <div key={g.id} className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 p-3 text-sm"><strong>{g.extension_key}</strong><span>+{g.units} · Until {new Date(g.expires_at).toLocaleDateString("en-GB")}</span></div>)}<Link className={`${secondary} mt-3`} href={href("storage")}>Add storage</Link></section>
          <section className={panel}><h2 className="text-base font-bold">Explore add-ons</h2><p className="mt-1 text-xs text-slate-600">Request standalone capacity or feature add-ons without changing your current <strong>{planName}</strong> plan.</p><div className="mt-3 grid gap-3 sm:grid-cols-2">{EXTENSION_CATEGORIES.map((c) => <details open key={c.key} className="rounded-lg border border-slate-200 p-3.5"><summary className="cursor-pointer font-semibold">{c.name} <span className="text-xs font-normal text-slate-500">· {c.benefit}</span></summary><div className="mt-3 space-y-3">{c.items.map((i) => { const reqMeta = ADDON_REQUEST_MAP[i.name]; const isPending = Boolean(reqMeta && pendingKeys.has(`extension:${reqMeta.requestKey}`)); return <div key={i.name} className="rounded-lg border border-slate-100 bg-slate-50/70 p-2.5"><div className="flex flex-wrap items-center justify-between gap-2"><div className="flex items-center gap-2"><strong className="text-sm">{i.name}</strong>{isPending && <span className="rounded-full bg-violet-50 px-2 py-0.5 text-[11px] font-semibold text-[#6500D4]">Pending review</span>}</div>{reqMeta && <span className="text-xs font-semibold text-slate-600">{reqMeta.unitLabel}</span>}</div><p className="mt-1 text-xs text-slate-600">{i.description}</p>{reqMeta && workspace ? <RequestUpgrade workspaceId={workspace.id} planKey={validPlanKey} requestType="extension" requestKey={reqMeta.requestKey} requestedUnits={reqMeta.units} notes={`Standalone add-on request: ${i.name} (${reqMeta.unitLabel}), retaining ${planName}.`} label={isPending ? `Update ${i.name.toLowerCase()} request` : `Request ${i.name.toLowerCase()}`} variant="secondary" /> : <Link className={`${secondary} mt-2`} href={href("billing")}>Ask billing</Link>}</div>; })}</div></details>)}</div></section>
        </>}
        {activeTab === "billing" && <>
          <section className={panel}><h2 className="text-base font-bold">Payment methods &amp; invoices</h2><p className="mt-2 text-sm text-slate-600">Checkout is not enabled. No payment method is required. Invoices are not issued by this portal yet.</p></section>
          <section className={panel}><h2 className="text-base font-bold">Your billing &amp; capacity requests</h2>{requestError ? <p role="alert" className="mt-2 text-sm">Request history unavailable.</p> : !requestRows?.length ? <p className="mt-2 text-sm">No billing or upgrade requests yet.</p> : <div className="mt-2 space-y-2">{requestRows.map((r) => <div key={r.id} className="rounded-lg border border-slate-200 p-3 text-sm"><div className="flex flex-wrap items-center justify-between gap-2"><div><strong className="capitalize">{(r.request_key || r.plan_key).replace(/_/g, " ")}</strong><span className="ml-2 rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-700">{r.request_type.replace(/_/g, " ")}</span>{r.current_plan_key && r.request_type !== "upgrade" && <span className="ml-2 text-xs text-slate-500">retains {r.current_plan_key}</span>}</div><div className="flex items-center gap-2"><span className="rounded-full bg-violet-50 px-2.5 py-0.5 text-xs font-semibold text-[#6500D4]">{STAGE_LABEL[r.progress_stage ?? ""] ?? r.status}</span><span className="text-xs text-slate-500">{new Date(r.created_at).toLocaleDateString("en-GB")}</span></div></div>{r.review_note && <p className="mt-1.5 text-xs text-slate-600">Reviewer note: {r.review_note}</p>}</div>)}</div>}</section>
          {workspace && <section className={panel}><h2 className="text-base font-bold">Billing support</h2><BillingInquiryForm workspaceId={workspace.id} /></section>}
          <Link href="/support" className={secondary}>Open support centre</Link>
        </>}
      </div>
    </div>
  );
}
