import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { listMyWorkspacesAndBrands } from "@/lib/workspaces/workspace-service";

const navigation = [
  { label: "Overview", href: "/dashboard", active: true },
  { label: "Create", href: "/dashboard/content-studio" },
  { label: "Calendar" },
  { label: "Content Library" },
  { label: "Brand Brain", href: "/dashboard/brands" },
  { label: "Social Accounts", href: "/dashboard/brands" },
  { label: "Campaigns" },
  { label: "Analytics" },
  { label: "Settings" },
];

export default async function DashboardPage() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const email = typeof data?.claims?.email === "string" ? data.claims.email : "Account";

  const workspaces = await listMyWorkspacesAndBrands();
  const brands = workspaces.flatMap((workspace) => workspace.brands);
  const brandCount = brands.length;

  return (
    <main className="min-h-screen bg-slate-50 text-slate-950">
      <div className="flex min-h-screen">
        <aside className="hidden w-64 shrink-0 border-r border-slate-200 bg-white lg:flex lg:flex-col">
          <div className="border-b border-slate-200 px-6 py-6">
            <p className="text-sm font-bold uppercase tracking-[0.2em] text-indigo-600">BrandMind</p>
            <p className="mt-1 text-xs text-slate-500">Brand intelligence & social operations</p>
          </div>
          <nav className="flex-1 space-y-1 p-4">
            {navigation.map((item) =>
              item.href ? (
                <Link
                  key={item.label}
                  href={item.href}
                  className={`flex items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium ${
                    item.active
                      ? "bg-slate-950 text-white"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-950"
                  }`}
                >
                  <span>{item.label}</span>
                  {!item.active && item.label === "Create" && (
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] uppercase tracking-wide text-slate-500">Live</span>
                  )}
                </Link>
              ) : (
                <div key={item.label} className="flex items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium text-slate-400">
                  <span>{item.label}</span>
                  <span className="text-[10px] uppercase tracking-wide">Soon</span>
                </div>
              ),
            )}
          </nav>
          <div className="border-t border-slate-200 p-4">
            <p className="truncate text-xs text-slate-500">{email}</p>
            <form action="/auth/signout" method="post" className="mt-3">
              <button type="submit" className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">
                Sign out
              </button>
            </form>
          </div>
        </aside>

        <div className="min-w-0 flex-1">
          <header className="border-b border-slate-200 bg-white px-5 py-5 sm:px-8 lg:px-10">
            <div className="mx-auto flex max-w-7xl items-center justify-between gap-4">
              <div>
                <p className="text-sm font-semibold text-indigo-600 lg:hidden">BrandMind</p>
                <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Overview</h1>
                <p className="mt-1 text-sm text-slate-500">Your brand operations command center.</p>
              </div>
              <Link href="/dashboard/content-studio" className="rounded-xl bg-slate-950 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800">
                + Create
              </Link>
            </div>
            <nav className="mx-auto mt-5 flex max-w-7xl gap-2 overflow-x-auto pb-1 lg:hidden">
              {navigation.map((item) =>
                item.href ? (
                  <Link key={item.label} href={item.href} className={`whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium ${item.active ? "bg-slate-950 text-white" : "bg-slate-100 text-slate-600"}`}>
                    {item.label}
                  </Link>
                ) : (
                  <span key={item.label} className="whitespace-nowrap rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-400">{item.label}</span>
                ),
              )}
            </nav>
          </header>

          <div className="mx-auto max-w-7xl space-y-8 px-5 py-7 sm:px-8 sm:py-9 lg:px-10">
            <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <MetricCard label="Brands" value={String(brandCount)} href="/dashboard/brands" />
              <MetricCard label="Brand Brain" value={brandCount ? "Active" : "Start here"} href="/dashboard/brands" />
              <MetricCard label="Content Studio" value="Ready" href="/dashboard/content-studio" />
              <MetricCard label="Publishing" value="Coming next" />
            </section>

            <section className="grid gap-6 xl:grid-cols-[1.5fr_0.9fr]">
              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-7">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-[0.16em] text-slate-400">Workflow</p>
                    <h2 className="mt-2 text-2xl font-bold tracking-tight">From brand knowledge to publishing</h2>
                    <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">
                      BrandMind follows the product structure: understand the brand, create grounded content, connect destinations, then publish, schedule, measure, and learn.
                    </p>
                  </div>
                  <Link href="/dashboard/brands" className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">Manage brands</Link>
                </div>

                <div className="mt-7 grid gap-3 md:grid-cols-5">
                  <WorkflowStep number="01" title="Brand Brain" detail="Source of truth" href="/dashboard/brands" />
                  <WorkflowStep number="02" title="Create" detail="Content Studio" href="/dashboard/content-studio" />
                  <WorkflowStep number="03" title="Connect" detail="Social destinations" href="/dashboard/brands" />
                  <WorkflowStep number="04" title="Publish" detail="Coming next" />
                  <WorkflowStep number="05" title="Learn" detail="Analytics & optimization" />
                </div>
              </div>

              <div className="rounded-2xl bg-slate-950 p-6 text-white shadow-sm sm:p-7">
                <p className="text-xs font-bold uppercase tracking-[0.16em] text-slate-400">Primary action</p>
                <h2 className="mt-2 text-2xl font-bold">Teach BrandMind a brand</h2>
                <p className="mt-2 text-sm leading-6 text-slate-300">
                  Start or improve a brand brain so every future content decision is grounded in approved brand context.
                </p>
                <Link href="/dashboard/brands" className="mt-6 inline-flex rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-slate-950 hover:bg-slate-100">Open Brand Brain</Link>
              </div>
            </section>

            <section>
              <div className="flex items-end justify-between gap-4">
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.16em] text-slate-400">Portfolio</p>
                  <h2 className="mt-1 text-2xl font-bold tracking-tight">Your brands</h2>
                </div>
                <Link href="/dashboard/brands" className="text-sm font-semibold text-indigo-600 hover:text-indigo-700">View all →</Link>
              </div>

              <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {brands.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-7 text-sm text-slate-500 md:col-span-2 xl:col-span-3">
                    No brands yet. Create your first brand to establish the Brand Brain foundation.
                  </div>
                ) : (
                  brands.slice(0, 6).map((brand) => (
                    <article key={brand.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <h3 className="text-lg font-bold">{brand.name}</h3>
                          {brand.website_url && <p className="mt-1 truncate text-xs text-slate-500">{brand.website_url}</p>}
                        </div>
                        <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-slate-500">{brand.status}</span>
                      </div>
                      <div className="mt-5 grid grid-cols-2 gap-2">
                        <Link href={`/dashboard/brands/${brand.id}`} className="rounded-lg bg-slate-950 px-3 py-2 text-center text-xs font-bold text-white hover:bg-slate-800">Brand Brain</Link>
                        <Link href={`/dashboard/brands/${brand.id}/content-studio`} className="rounded-lg border border-slate-300 px-3 py-2 text-center text-xs font-bold text-slate-700 hover:bg-slate-50">Create</Link>
                      </div>
                    </article>
                  ))
                )}
              </div>
            </section>
          </div>
        </div>
      </div>
    </main>
  );
}

function MetricCard({ label, value, href }: { label: string; value: string; href?: string }) {
  const content = <><p className="text-sm font-medium text-slate-500">{label}</p><p className="mt-2 text-xl font-bold text-slate-950">{value}</p></>;
  return href ? <Link href={href} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-md">{content}</Link> : <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">{content}</div>;
}

function WorkflowStep({ number, title, detail, href }: { number: string; title: string; detail: string; href?: string }) {
  const content = <div className="rounded-xl border border-slate-200 p-4"><p className="text-xs font-bold text-slate-400">{number}</p><p className="mt-3 text-sm font-bold">{title}</p><p className="mt-1 text-xs leading-5 text-slate-500">{detail}</p></div>;
  return href ? <Link href={href} className="block transition hover:-translate-y-0.5">{content}</Link> : <div>{content}</div>;
}
