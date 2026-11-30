import Link from "next/link";
import AppIcon from "@/components/app-icon";
import PlanUsageMeter from "@/components/billing/plan-usage-meter";
import RequestUpgrade from "./request-upgrade";
import BillingInquiryForm from "./billing-inquiry-form";
import { createClient } from "@/lib/supabase/server";
import { getActiveWorkspace, listMyWorkspacesAndBrands } from "@/lib/workspaces/workspace-service";
import { getWorkspaceUsageSummary } from "@/lib/billing/workspace-usage";
import { recommendExtensions } from "@/lib/billing/extension-recommendations";
import {
  OFFERS,
  METER_LABELS,
  AI_PASS,
  CORE_MODULES,
  EXTENSION_CATEGORIES,
  CLOUD_IMPORT_STARTER,
  STORAGE_PACKAGES,
  NON_DESTRUCTIVE_EXPIRY_POLICY,
} from "@/lib/billing/arstarcom-offers";

function formatStorageAllowance(storageMb: number | null): string {
  if (storageMb === null) return "Configured by agreement";
  if (storageMb >= 1024 && storageMb % 1024 === 0) {
    return `${storageMb / 1024} GiB (${storageMb.toLocaleString("en-US")} MiB)`;
  }
  return `${storageMb.toLocaleString("en-US")} MB`;
}

export default async function PlansPage() {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub) return <main className="p-8">Sign in to view usage.</main>;

  const { data: profile } = await supabase.auth.getUser();
  const preferred = OFFERS.find((p) => p.key === profile.user?.user_metadata?.arstar_plan_interest && p.key !== "free");
  const workspace = await getActiveWorkspace(await listMyWorkspacesAndBrands());
  const summary = workspace ? await getWorkspaceUsageSummary(workspace.id) : null;
  const activeExtensions = summary?.activeExtensions ?? [];
  const suggestions = recommendExtensions({
    role: profile.user?.user_metadata?.arstar_profile_role,
    goals: profile.user?.user_metadata?.arstar_profile_goals,
    workflow: profile.user?.user_metadata?.arstar_profile_workflow,
    segment: profile.user?.user_metadata?.arstar_onboarding_segment,
    activeKeys: activeExtensions.map((g) => g.extension_key),
  });

  const extensionLabels: Record<string, string> = {
    advancedBrand: "Advanced brand research",
    advancedAnalytics: "Legacy external analytics extension",
    campaigns: "Campaigns",
    recurringWorkflows: "Recurring workflows",
    multiBrandCampaigns: "Multi-brand campaigns",
    bulkDesign: "Bulk design",
    teamWorkflows: "Team workflows",
    crm: "CRM automation & workflows",
    customerEmailDraft: "Customer email drafts",
    customerEmailSend: "Customer email sending",
    customerMessaging: "Customer messaging",
    conversionAnalytics: "Conversion analytics",
    storageMB: "Storage capacity (MiB)",
    brands: "Additional brands",
    socialAccounts: "Additional social accounts",
    publications: "Additional publications",
    teamMembers: "Additional team members",
    aiActions: "Additional AI actions",
  };

  const currentAccess = summary ? summary.planLabel : !workspace ? "Free / Manage" : "Unavailable";
  const storageAlert = summary?.storageThreshold;

  return (
    <main className="ar-plans-compact min-h-screen bg-white px-4 py-6 text-slate-900 sm:px-6">
      <div className="mx-auto max-w-6xl space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Plans, usage &amp; extensions</h1>
            <p className="mt-1 text-sm text-slate-600">
              All social analytics, local AI, CRM basics, and manual workflows stay free across every tier.
            </p>
          </div>
          <Link
            href="#extensions"
            className="inline-flex items-center gap-1.5 rounded-md border border-[#0F52BA] px-4 py-2 text-sm font-semibold text-[#0F52BA]"
          >
            <AppIcon name="sparkles" size={15} /> Explore extensions
          </Link>
        </header>

        <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5" aria-label="Your access">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold">Your ARSTARCOM workspace</h2>
              {summary?.accessClassification && (
                <p className="mt-0.5 text-xs text-slate-600">{summary.accessClassification.detailLabel}</p>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {summary?.accessClassification && (
                <span
                  className={`rounded-md px-2.5 py-1 text-xs font-semibold ${
                    summary.accessClassification.isVerifiedPaid
                      ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                      : summary.accessClassification.accessSource === "admin_grant" || summary.accessClassification.accessSource === "trial"
                        ? "bg-amber-50 text-amber-900 border border-amber-200"
                        : "bg-slate-100 text-slate-700"
                  }`}
                >
                  {summary.accessClassification.displayBadge}
                </span>
              )}
              <span className="rounded-md bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-900">
                {currentAccess}
                {summary?.perBrandAccountLimit !== undefined
                  ? ` · ${summary.perBrandAccountLimit === null ? "Unlimited/brand" : `${summary.perBrandAccountLimit} accounts/brand`}`
                  : ""}
              </span>
            </div>
          </div>
          <p className="mt-1 text-sm text-slate-600">{NON_DESTRUCTIVE_EXPIRY_POLICY}</p>

          {summary?.degraded && (
            <p role="alert" className="mt-3 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">
              Partial usage metrics unavailable ({summary.unavailableMetrics.join(", ")}). Quota enforcement fails closed safely until verification recovers.
            </p>
          )}

          {storageAlert?.nonDestructiveNotice && (
            <p
              role={storageAlert.level === "blocked_100" ? "alert" : "status"}
              className="mt-3 rounded-lg border border-[#D4A63A] bg-amber-50 px-3 py-2 text-xs font-medium text-slate-900"
            >
              {storageAlert.nonDestructiveNotice}
            </p>
          )}

          <div className="mt-3">
            <PlanUsageMeter
              state={{
                planName: currentAccess,
                paymentStatus: summary?.paymentStatus,
                usage: {
                  accounts: summary?.usage.accounts ?? null,
                  brands: summary?.usage.brands ?? null,
                  publications: summary?.usage.publications ?? null,
                  ai_actions: summary?.usage.ai_actions ?? null,
                  reports: summary?.usage.reports ?? null,
                  campaigns: summary?.usage.campaigns ?? null,
                  storage: summary?.usage.storage_mb ?? null,
                },
                limits: {
                  accounts: summary?.limits.accounts ?? null,
                  brands: summary?.limits.brands ?? null,
                  publications: summary?.limits.publications ?? null,
                  ai_actions: summary?.limits.ai_actions ?? null,
                  reports: summary?.limits.reports ?? null,
                  campaigns: summary?.limits.campaigns ?? null,
                  storage: summary?.limits.storage_mb ?? null,
                },
              }}
              metrics={["accounts", "publications", "brands", "ai_actions"]}
              compact
            />
            <details className="mt-2">
              <summary className="cursor-pointer text-xs font-medium">
                Additional workspace meters (Storage, Reports, Campaigns)
              </summary>
              <div className="mt-2">
                <PlanUsageMeter
                  state={{
                    planName: "Storage & Campaign capacity",
                    usage: {
                      storage: summary?.usage.storage_mb ?? null,
                      reports: summary?.usage.reports ?? null,
                      campaigns: summary?.usage.campaigns ?? null,
                    },
                    limits: {
                      storage: summary?.limits.storage_mb ?? null,
                      reports: summary?.limits.reports ?? null,
                      campaigns: summary?.limits.campaigns ?? null,
                    },
                  }}
                  metrics={["storage", "reports", "campaigns"]}
                  compact
                />
              </div>
            </details>
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 p-4 sm:p-5">
          <h2 className="text-lg font-bold">Active extensions</h2>
          {!summary && workspace ? (
            <p role="alert" className="mt-2 text-sm text-slate-600">
              Extension records are unavailable.
            </p>
          ) : activeExtensions.length ? (
            <div className="mt-3 space-y-2">
              {activeExtensions.map((g) => (
                <div
                  key={g.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-200 p-3 text-sm"
                >
                  <div>
                    <strong>{extensionLabels[g.extension_key] ?? g.extension_key}</strong>
                    <p className="text-xs text-slate-600">
                      Granted units: +{g.units}
                      {g.scope_type === "brand" ? " (brand-scoped)" : g.scope_type === "shared_capacity" ? " (shared capacity)" : ""} · Active through{" "}
                      {new Date(g.expires_at).toLocaleDateString("en-GB", { timeZone: "Africa/Kampala" })}
                    </p>
                  </div>
                  <span className="rounded bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700">
                    Active capacity
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-2 text-sm text-slate-600">No active extension grants on this workspace.</p>
          )}
          <p className="mt-2 text-xs text-slate-600">
            Self-serve checkout disabled; verified grants apply automatically. {preferred ? `Saved interest: ${preferred.name}.` : ""}
          </p>
        </section>

        {suggestions.length > 0 && (
          <section className="ar-value-recommendations rounded-lg border border-slate-200 p-3" aria-label="Recommended optional extensions">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2>Relevant extensions</h2>
              <Link className="text-xs text-[#0F52BA]" href="/dashboard/onboarding?step=goals">
                Edit objectives
              </Link>
            </div>
            <p className="mt-1 text-xs text-slate-600">Optional capabilities aligned to your goals; purchases remain disabled.</p>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              {suggestions.map((item) => (
                <article key={item.key} className="rounded-md border border-slate-200 p-2">
                  <small className="text-xs text-slate-600">{item.category}</small>
                  <h3 className="text-sm font-semibold">{item.name}</h3>
                  <p className="mt-1 text-xs">{item.benefit}</p>
                </article>
              ))}
            </div>
          </section>
        )}

        <section aria-label="Independent storage packages" className="rounded-xl border border-slate-200 p-4 sm:p-5">
          <h2 className="text-lg font-bold">Independent storage packages (research pricing)</h2>
          <p className="mt-1 text-xs text-slate-600">
            Add capacity without upgrading unrelated features. Alerts fire at 80%, 95%, and 100%; files are never deleted on expiry. Prices below are research scenarios only and are not billed.
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
            {STORAGE_PACKAGES.map((pack) => (
              <div key={pack.key} className="rounded-lg border border-slate-200 p-3">
                <strong className="block text-sm text-[#0F52BA]">{pack.storageGiB} GB</strong>
                <span className="block text-xs text-slate-600">{pack.storageMiB.toLocaleString("en-US")} MiB</span>
                <span className="mt-1 block text-xs font-semibold text-slate-900">
                  ${(pack.researchMonthlyUsdCents / 100).toFixed(2)}/mo (research)
                </span>
                <span className="mt-0.5 block text-[11px] text-slate-500">Not billed · Inactive</span>
              </div>
            ))}
          </div>
        </section>

        <details aria-label="Free core software" className="rounded-lg border border-slate-200 p-3">
          <summary className="cursor-pointer font-semibold">What is included in your free software</summary>
          <p className="mt-1 text-sm text-slate-600">Core tools, free analytics, and CRM basics stay free across every tier.</p>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[520px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200">
                  <th className="p-2">Tool</th>
                  <th className="p-2">Free core</th>
                  <th className="p-2">Optional added value</th>
                </tr>
              </thead>
              <tbody>
                {CORE_MODULES.map((item) => (
                  <tr key={item.name} className="border-b border-slate-100">
                    <th scope="row" className="p-2 font-semibold">{item.name}</th>
                    <td className="p-2">{item.included}</td>
                    <td className="p-2 text-slate-600">{item.extra}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <details className="mt-4 rounded-md border border-slate-200 p-3">
            <summary className="cursor-pointer text-sm font-semibold">Baseline Free / Manage allowances</summary>
            <dl className="mt-3 grid grid-cols-2 gap-2 text-sm sm:grid-cols-3">
              {[
                { label: "Brands", value: "1" },
                { label: "Social accounts", value: "4 per brand" },
                { label: "Storage", value: "100 MB" },
                { label: "External AI actions", value: "50 / month" },
                { label: "Publications", value: "60 / month" },
                { label: "Direct cloud imports", value: CLOUD_IMPORT_STARTER.included + " starter imports" },
              ].map((item) => (
                <div key={item.label}>
                  <dt className="text-xs text-slate-600">{item.label}</dt>
                  <dd className="font-semibold">{item.value}</dd>
                </div>
              ))}
            </dl>
          </details>
        </details>

        <section id="extensions" aria-label="Optional extensions" className="scroll-mt-6">
          <h2 className="text-xl font-bold">Explore extensions</h2>
          <p className="mt-1 text-sm text-slate-600">Optional modular additions — checkout disabled.</p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {EXTENSION_CATEGORIES.map((item) => (
              <article key={item.key} className="rounded-lg border border-slate-200 border-t-[#D4A63A] p-4">
                <h3 className="font-semibold text-[#0F52BA]">{item.name}</h3>
                <p className="mt-1 text-sm font-medium">{item.benefit}</p>
                <div className="mt-3 space-y-3">
                  {item.items.map((extension) => (
                    <div key={extension.name} className="border-t border-slate-100 pt-2">
                      <h4 className="text-sm font-semibold">{extension.name}</h4>
                      <p className="mt-0.5 text-xs text-slate-600">{extension.description}</p>
                    </div>
                  ))}
                </div>
                <p className="mt-3 text-xs text-slate-600">Not available for checkout yet</p>
              </article>
            ))}
          </div>
          <article className="mt-3 rounded-lg border border-slate-200 p-4">
            <h3 className="font-semibold">AI action extension</h3>
            <p className="mt-1 text-sm">
              Proposed: ${(AI_PASS.priceCents / 100).toFixed(2)} for {AI_PASS.additionalActions} additional actions over {AI_PASS.days} days.
            </p>
            <p className="mt-2 text-xs text-slate-600">Purchases disabled pending billing verification.</p>
          </article>
        </section>

        <section aria-label="Optional value packages">
          <h2 className="text-xl font-bold">Subscription tiers (proposed)</h2>
          <p className="mt-1 text-sm text-slate-600">
            Free ($0), Pro ($9.99/mo), Plus ($49.99/mo), and Custom (explicit agreement). Payment processing disabled.
          </p>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            {OFFERS.filter((p) => p.key !== "free").map((p) => (
              <article key={p.key} className="flex flex-col rounded-lg border border-slate-200 border-t-[#D4A63A] p-4">
                <h3 className="font-semibold text-[#0F52BA]">{p.key === "custom" ? "Custom / Negotiated" : p.name}</h3>
                <p className="mt-1 text-xs text-slate-600">{p.purpose}</p>
                <p className="mt-2 text-xl font-bold">
                  {p.monthlyCents === null ? "By agreement" : "$" + (p.monthlyCents / 100).toFixed(2)}
                </p>
                {!!p.monthlyCents && <p className="text-xs text-slate-600">per month (proposed)</p>}
                <div className="mt-3 space-y-2 border-t border-slate-200 pt-3 text-sm">
                  <p>{p.brands === null ? "Configured brand capacity" : `${p.brands} brands total`}</p>
                  <p>
                    {p.accountsPerBrand === null
                      ? p.key === "plus"
                        ? "Unlimited social accounts / brand"
                        : "Configured accounts / brand"
                      : `${p.accountsPerBrand} social accounts / brand${p.key === "pro" ? " (15 max)" : ""}`}
                  </p>
                  <p>{formatStorageAllowance(p.storageMB)}</p>
                  <p>{p.permissions} capabilities</p>
                </div>
                {workspace && (p.key === "pro" || p.key === "plus" || p.key === "custom") && (
                  <RequestUpgrade workspaceId={workspace.id} planKey={p.key} />
                )}
              </article>
            ))}
          </div>
          <details className="mt-3 rounded-lg border border-slate-200 p-4">
            <summary className="cursor-pointer text-sm font-semibold">Compare proposed total allowances</summary>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[480px] text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200">
                    <th className="p-2">Usage</th>
                    {OFFERS.map((p) => (
                      <th key={p.key} className="p-2">
                        {p.key === "free" ? "Free" : p.key === "custom" ? "Custom" : p.name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {(Object.keys(METER_LABELS) as (keyof typeof METER_LABELS)[])
                    .filter((k) => !["canvaImports", "driveImports", "adobeImports"].includes(k))
                    .map((k) => (
                      <tr key={k} className="border-b border-slate-100">
                        <td className="p-2">
                          {METER_LABELS[k]}
                          {k === "workflows" ? " (active)" : " / month"}
                        </td>
                        {OFFERS.map((p) => (
                          <td key={p.key} className="p-2">
                            {p.allowances?.[k]?.toLocaleString() ?? "Explicit grant"}
                          </td>
                        ))}
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </details>
        </section>

        {workspace && (
          <section className="rounded-xl border border-slate-200 p-4 sm:p-5" aria-label="Billing inquiry">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-bold">Billing &amp; quota review</h2>
              <Link href="/support" className="inline-flex min-h-9 items-center gap-1.5 text-xs font-semibold text-[#0F52BA]">
                <AppIcon name="help-circle" size={14} /> Support centre
              </Link>
            </div>
            <p className="mt-1 text-xs text-slate-600">
              Questions about upgrade reviews, extension scopes, or quota counts go straight to billing operations.
            </p>
            <BillingInquiryForm workspaceId={workspace.id} />
          </section>
        )}

        <Link href="/dashboard/settings" className="inline-flex min-h-9 items-center gap-1.5 text-sm font-semibold text-[#0F52BA]">
          <AppIcon name="settings" size={15} /> Settings
        </Link>
      </div>
    </main>
  );
}
