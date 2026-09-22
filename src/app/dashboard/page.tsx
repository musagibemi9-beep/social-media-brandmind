import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { listMyWorkspacesAndBrands, getActiveWorkspace } from "@/lib/workspaces/workspace-service";

export default async function DashboardPage() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const email = typeof data?.claims?.email === "string" ? data.claims.email : "Account";
  const workspaces = await listMyWorkspacesAndBrands();
  const activeWorkspace = await getActiveWorkspace(workspaces);
  const brands = activeWorkspace?.brands ?? [];
  const brandIds = brands.map((brand) => brand.id);

  const [{ data: accounts }, { data: contentItems }] = await Promise.all([
    brandIds.length
      ? supabase.from("social_accounts").select("id,brand_id,platform,account_name,username,status").in("brand_id", brandIds)
      : Promise.resolve({ data: [] }),
    brandIds.length
      ? supabase.from("content_items").select("id,brand_id,title,caption,status,updated_at,published_at,scheduled_at").in("brand_id", brandIds).order("updated_at", { ascending: false }).limit(30)
      : Promise.resolve({ data: [] }),
  ]);

  const connectedAccounts = (accounts ?? []).filter((account) => account.status === "connected");
  const accountIds = connectedAccounts.map((account) => account.id);
  const contentIds = (contentItems ?? []).map((item) => item.id);

  const { data: targets } = accountIds.length && contentIds.length
    ? await supabase.from("content_targets")
        .select("id,content_id,social_account_id,status,scheduled_at,published_at,last_error")
        .in("social_account_id", accountIds)
        .in("content_id", contentIds)
        .order("scheduled_at", { ascending: true, nullsFirst: false })
    : { data: [] };

  const items = contentItems ?? [];
  const targetRows = targets ?? [];
  const drafts = items.filter((item) => item.status === "draft").length;
  const scheduled = targetRows.filter((target) => target.status === "queued" && target.scheduled_at).length;
  const published = targetRows.filter((target) => target.status === "published").length;
  const failed = targetRows.filter((target) => target.status === "failed").length;
  const upcoming = targetRows.filter((target) => target.status === "queued" && target.scheduled_at && new Date(target.scheduled_at) >= new Date()).slice(0, 5);
  const contentById = new Map(items.map((item) => [item.id, item]));
  const accountById = new Map(connectedAccounts.map((account) => [account.id, account]));

  return (
    <div className="mx-auto max-w-[1400px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      <header className="flex flex-col justify-between gap-5 rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-zinc-400">Home</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight">Dashboard</h1>
          <p className="mt-1 text-sm text-zinc-500">Your publishing activity, upcoming content, and workspace status.</p>
          <p className="mt-2 text-xs text-zinc-400">{email}</p>
        </div>
        {connectedAccounts.length > 0 && (
          <Link href="/dashboard/content-studio" className="inline-flex rounded-xl bg-zinc-900 px-4 py-2.5 text-sm font-bold text-white">
            + Create content
          </Link>
        )}
      </header>

      {connectedAccounts.length === 0 ? (
        <section className="mt-6 rounded-3xl bg-zinc-950 p-8 text-white sm:p-12">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-zinc-500">Get started</p>
          <h2 className="mt-3 max-w-2xl text-3xl font-bold sm:text-4xl">Connect your social channels.</h2>
          <p className="mt-4 max-w-2xl text-sm leading-6 text-zinc-300">
            Connect the destinations this workspace manages. Once connected, BrandMind will show publishing activity, upcoming posts, and performance here.
          </p>
          <Link href="/dashboard/social-accounts" className="mt-7 inline-flex rounded-xl bg-white px-5 py-3 text-sm font-bold text-zinc-950">
            Connect Social Accounts
          </Link>
          <div className="mt-8 grid gap-3 sm:grid-cols-3">
            <OnboardingCard title="Facebook" detail="Connect Pages for publishing." />
            <OnboardingCard title="Instagram" detail="Connect a professional account." />
            <OnboardingCard title="LinkedIn" detail="Connect an account for publishing." />
          </div>
        </section>
      ) : (
        <>
          <section className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <MetricCard label="Drafts" value={String(drafts)} href="/dashboard/content?status=draft" />
            <MetricCard label="Scheduled" value={String(scheduled)} href="/dashboard/calendar" />
            <MetricCard label="Published" value={String(published)} href="/dashboard/content?status=published" />
            <MetricCard label="Failed" value={String(failed)} href="/dashboard/content?status=failed" />
          </section>

          <section className="mt-6 grid gap-6 xl:grid-cols-[1.5fr_0.8fr]">
            <div className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm">
              <div className="flex items-end justify-between gap-4">
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.16em] text-zinc-400">Upcoming Posts</p>
                  <h2 className="mt-1 text-2xl font-bold">Next to publish</h2>
                </div>
                <Link href="/dashboard/calendar" className="text-sm font-semibold text-zinc-600 hover:text-zinc-950">View calendar →</Link>
              </div>
              <div className="mt-5 space-y-3">
                {!upcoming.length ? (
                  <p className="rounded-xl bg-zinc-50 p-5 text-sm text-zinc-500">Nothing scheduled yet. Create content and schedule it to a connected destination.</p>
                ) : upcoming.map((target) => {
                  const content = contentById.get(target.content_id);
                  const account = accountById.get(target.social_account_id);
                  return (
                    <div key={target.id} className="flex flex-col justify-between gap-3 rounded-xl border border-zinc-200 p-4 sm:flex-row sm:items-center">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold">{content?.title || "Untitled content"}</p>
                        <p className="mt-1 text-xs text-zinc-500">{account?.account_name || account?.username || "Connected account"} · {account?.platform || "destination"}</p>
                      </div>
                      <time className="shrink-0 text-sm font-semibold">{formatDate(target.scheduled_at)}</time>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="rounded-2xl bg-zinc-950 p-6 text-white shadow-sm">
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-zinc-500">Quick Actions</p>
              <div className="mt-4 grid gap-3">
                <ActionLink href="/dashboard/content-studio" label="Create Content" />
                <ActionLink href="/dashboard/calendar" label="Schedule Post" />
                <ActionLink href="/dashboard/social-accounts" label="Connect Social" />
                <ActionLink href="/dashboard/analytics" label="View Insights" />
              </div>
            </div>
          </section>

          <section className="mt-6 rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm">
            <div className="flex items-end justify-between gap-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.16em] text-zinc-400">Recent Content</p>
                <h2 className="mt-1 text-2xl font-bold">Latest activity</h2>
              </div>
              <Link href="/dashboard/content" className="text-sm font-semibold text-zinc-600 hover:text-zinc-950">View all →</Link>
            </div>
            <div className="mt-5 overflow-x-auto">
              {!items.length ? (
                <p className="rounded-xl bg-zinc-50 p-5 text-sm text-zinc-500">No content yet. Create your first post.</p>
              ) : (
                <div className="min-w-[620px]">
                  <div className="grid grid-cols-[1.6fr_0.7fr_0.7fr_0.9fr] gap-4 border-b px-3 pb-3 text-xs font-bold uppercase tracking-wide text-zinc-400">
                    <span>Content</span><span>Status</span><span>Updated</span><span>Published</span>
                  </div>
                  {items.slice(0, 6).map((item) => (
                    <div key={item.id} className="grid grid-cols-[1.6fr_0.7fr_0.7fr_0.9fr] gap-4 border-b px-3 py-4 text-sm last:border-0">
                      <div>
                        <p className="font-semibold">{item.title || "Untitled content"}</p>
                        <p className="mt-1 line-clamp-1 text-xs text-zinc-500">{item.caption}</p>
                      </div>
                      <span className="capitalize text-zinc-600">{item.status}</span>
                      <span className="text-zinc-500">{formatDate(item.updated_at)}</span>
                      <span className="text-zinc-500">{item.published_at ? formatDate(item.published_at) : "—"}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>

          <section className="mt-6 grid gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm">
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-zinc-400">Connected Accounts</p>
              <h2 className="mt-1 text-2xl font-bold">{connectedAccounts.length} connected</h2>
              <div className="mt-4 flex flex-wrap gap-2">
                {connectedAccounts.map((account) => (
                  <span key={account.id} className="rounded-full bg-zinc-100 px-3 py-1.5 text-sm capitalize">
                    {account.account_name || account.username || account.platform}
                  </span>
                ))}
              </div>
              <Link href="/dashboard/social-accounts" className="mt-5 inline-block text-sm font-semibold text-zinc-600 hover:text-zinc-950">Manage social accounts →</Link>
            </div>

            <div className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm">
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-zinc-400">Insights</p>
              <h2 className="mt-1 text-2xl font-bold">Publishing activity</h2>
              <div className="mt-5 grid grid-cols-3 gap-3">
                <MiniMetric label="Posts" value={String(published)} />
                <MiniMetric label="Scheduled" value={String(scheduled)} />
                <MiniMetric label="Failed" value={String(failed)} />
              </div>
              <p className="mt-4 text-xs leading-5 text-zinc-500">Provider reach, engagement, impressions, and follower metrics will appear here as analytics integrations are connected.</p>
              <Link href="/dashboard/analytics" className="mt-4 inline-block text-sm font-semibold text-zinc-600 hover:text-zinc-950">Open insights →</Link>
            </div>
          </section>
        </>
      )}
    </div>
  );
}

function formatDate(value: string | null) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("en-UG", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

function MetricCard({ label, value, href }: { label: string; value: string; href: string }) {
  return (
    <Link href={href} className="group rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-zinc-400 hover:shadow-md">
      <p className="text-sm font-medium text-zinc-500">{label}</p>
      <div className="mt-3 flex items-end justify-between gap-3"><p className="text-3xl font-bold tracking-tight">{value}</p><span className="text-xs font-semibold text-zinc-400 transition group-hover:text-zinc-700">View →</span></div>
    </Link>
  );
}

function ActionLink({ href, label }: { href: string; label: string }) {
  return <Link href={href} className="rounded-xl border border-zinc-700 px-4 py-3 text-sm font-semibold text-white hover:bg-zinc-900">{label}</Link>;
}

function MiniMetric({ label, value }: { label: string; value: string }) {
  return <div className="rounded-xl bg-zinc-50 p-4"><p className="text-xs text-zinc-500">{label}</p><p className="mt-1 text-xl font-bold">{value}</p></div>;
}

function OnboardingCard({ title, detail }: { title: string; detail: string }) {
  return <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-4"><p className="font-semibold">{title}</p><p className="mt-1 text-xs leading-5 text-zinc-400">{detail}</p></div>;
}
