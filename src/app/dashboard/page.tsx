import Link from "next/link";
import SocialPlatformIcon from "@/components/social-platform-icon";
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
    ? await supabase.from("content_targets").select("id,content_id,social_account_id,status,scheduled_at,published_at,last_error").in("social_account_id", accountIds).in("content_id", contentIds).order("scheduled_at", { ascending: true, nullsFirst: false })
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
    <div className="bm-dashboard-v3 mx-auto w-full max-w-[1600px] px-5 py-7 sm:px-7 lg:px-10 lg:py-9">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-medium text-slate-500">{activeWorkspace?.name ?? "Workspace"} <span className="mx-1.5 text-slate-300">/</span> Overview</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900 sm:text-[34px]">Good to see you.</h1>
          <p className="mt-2 text-sm text-slate-500">Here's what's happening across your social channels.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/dashboard/calendar" className="inline-flex h-10 items-center justify-center rounded-lg border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50">View calendar</Link>
          <Link href="/dashboard/content-studio" className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[#3157D5] px-4 text-sm font-semibold text-white shadow-sm hover:bg-[#2748B7]"><span className="text-base">+</span> Create post</Link>
        </div>
      </div>

      {brands.length === 0 ? (
        <section className="mt-8 rounded-2xl border border-slate-200 bg-white p-8 sm:p-10">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-50 text-2xl text-[#3157D5]">◇</div>
          <p className="mt-6 text-xs font-bold uppercase tracking-wider text-[#3157D5]">Getting started · 1 of 3</p>
          <h2 className="mt-2 text-2xl font-bold text-slate-900">Create your first brand</h2>
          <p className="mt-2 max-w-lg text-sm leading-6 text-slate-500">Set up a brand to organize your content, voice, channels and publishing schedule.</p>
          <Link href="/dashboard/brands" className="mt-6 inline-flex h-10 items-center rounded-lg bg-[#3157D5] px-4 text-sm font-semibold text-white hover:bg-[#2748B7]">Add a brand <span className="ml-2">→</span></Link>
        </section>
      ) : connectedAccounts.length === 0 ? (
        <section className="mt-8 grid gap-5 lg:grid-cols-[1.4fr_.8fr]">
          <div className="rounded-2xl border border-slate-200 bg-white p-8">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-50 text-2xl text-[#3157D5]">◎</div>
            <p className="mt-6 text-xs font-bold uppercase tracking-wider text-[#3157D5]">Getting started · 2 of 3</p>
            <h2 className="mt-2 text-2xl font-bold text-slate-900">Connect your social accounts</h2>
            <p className="mt-2 max-w-lg text-sm leading-6 text-slate-500">Connect the channels you manage to prepare content and publish from one place.</p>
            <Link href="/dashboard/social-accounts" className="mt-6 inline-flex h-10 items-center rounded-lg bg-[#3157D5] px-4 text-sm font-semibold text-white hover:bg-[#2748B7]">Connect accounts <span className="ml-2">→</span></Link>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-6">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Workspace summary</p>
            <p className="mt-3 text-xl font-bold text-slate-900">{activeWorkspace?.name ?? "Workspace"}</p>
            <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4 text-sm"><span className="text-slate-500">Brands</span><span className="font-semibold text-slate-900">{brands.length}</span></div>
          </div>
        </section>
      ) : (
        <>
          <section className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <MetricCard label="Drafts" value={String(drafts)} href="/dashboard/content?status=draft" accent="violet" />
            <MetricCard label="Scheduled posts" value={String(scheduled)} href="/dashboard/calendar" accent="cyan" />
            <MetricCard label="Published posts" value={String(published)} href="/dashboard/content?status=published" accent="pink" />
            <MetricCard label="Needs attention" value={String(failed)} href="/dashboard/content?status=failed" accent="amber" />
          </section>

          <section className="mt-7 grid gap-5 xl:grid-cols-[minmax(0,1.55fr)_minmax(300px,.8fr)]">
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
              <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 sm:px-6">
                <div><h2 className="text-base font-bold text-slate-900">Publishing queue</h2><p className="mt-1 text-xs text-slate-500">What's coming up next</p></div>
                <Link href="/dashboard/calendar" className="text-sm font-semibold text-[#3157D5] hover:text-[#2748B7]">Open calendar →</Link>
              </div>
              {!upcoming.length ? (
                <div className="px-6 py-12 text-center">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-xl text-slate-500">◷</div>
                  <p className="mt-4 text-sm font-semibold text-slate-800">Nothing scheduled yet</p>
                  <p className="mt-1 text-sm text-slate-500">Create a post and choose when it should go live.</p>
                  <Link href="/dashboard/content-studio" className="mt-4 inline-flex text-sm font-semibold text-[#3157D5]">Create a post →</Link>
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {upcoming.map((target) => {
                    const content = contentById.get(target.content_id);
                    const account = accountById.get(target.social_account_id);
                    return <div key={target.id} className="flex items-center gap-3 px-5 py-4 sm:px-6">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-700"><SocialPlatformIcon platform={account?.platform || ""} size={19} /></span>
                      <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold text-slate-800">{content?.title || "Untitled content"}</p><p className="mt-1 truncate text-xs text-slate-500">{account?.account_name || account?.username || "Connected account"} · {account?.platform || "destination"}</p></div>
                      <time className="shrink-0 rounded-md bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-600">{formatDate(target.scheduled_at)}</time>
                    </div>;
                  })}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white">
              <div className="border-b border-slate-100 px-5 py-4"><h2 className="text-base font-bold text-slate-900">Quick actions</h2><p className="mt-1 text-xs text-slate-500">Keep your workflow moving</p></div>
              <div className="grid gap-2 p-4">
                <ActionLink href="/dashboard/content-studio" label="Create content" icon="✦" />
                <ActionLink href="/dashboard/calendar" label="Schedule a post" icon="◷" />
                <ActionLink href="/dashboard/social-accounts" label="Manage channels" icon="◎" />
                <ActionLink href="/dashboard/analytics" label="View analytics" icon="↗" />
              </div>
              <div className="mx-4 mb-4 rounded-xl bg-indigo-50 p-4"><p className="text-xs font-semibold text-[#3157D5]">Your workspace</p><p className="mt-1 text-sm font-bold text-slate-900">{activeWorkspace?.name ?? "Workspace"}</p><p className="mt-1 text-xs text-slate-500">{brands.length} brand{brands.length === 1 ? "" : "s"} · {connectedAccounts.length} connected channel{connectedAccounts.length === 1 ? "" : "s"}</p></div>
            </div>
          </section>

          <section className="mt-7 grid gap-5 xl:grid-cols-[minmax(0,1.35fr)_minmax(300px,.8fr)]">
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
              <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 sm:px-6"><div><h2 className="text-base font-bold text-slate-900">Recent content</h2><p className="mt-1 text-xs text-slate-500">Your latest drafts and posts</p></div><Link href="/dashboard/content" className="text-sm font-semibold text-[#3157D5]">View library →</Link></div>
              {!items.length ? <p className="px-6 py-12 text-center text-sm text-slate-500">Your content will appear here when you create it.</p> : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[560px] text-left text-sm">
                    <thead><tr className="border-b border-slate-100 text-xs font-semibold uppercase tracking-wide text-slate-400"><th className="px-5 py-3 sm:px-6">Content</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Updated</th><th className="px-5 py-3 sm:px-6">Published</th></tr></thead>
                    <tbody>{items.slice(0,6).map((item)=><tr key={item.id} className="border-b border-slate-50 last:border-0 hover:bg-slate-50/70"><td className="max-w-[280px] px-5 py-4 sm:px-6"><p className="truncate font-semibold text-slate-800">{item.title || "Untitled content"}</p><p className="mt-1 truncate text-xs text-slate-500">{item.caption}</p></td><td className="px-4 py-4"><StatusPill status={item.status}/></td><td className="whitespace-nowrap px-4 py-4 text-xs text-slate-500">{formatDate(item.updated_at)}</td><td className="whitespace-nowrap px-5 py-4 text-xs text-slate-500 sm:px-6">{item.published_at ? formatDate(item.published_at) : "—"}</td></tr>)}</tbody>
                  </table>
                </div>
              )}
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white">
              <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4"><div><h2 className="text-base font-bold text-slate-900">Connected channels</h2><p className="mt-1 text-xs text-slate-500">Accounts in this workspace</p></div><Link href="/dashboard/social-accounts" className="text-sm font-semibold text-[#3157D5]">Manage →</Link></div>
              <div className="divide-y divide-slate-100">
                {connectedAccounts.slice(0,7).map((account)=><div key={account.id} className="flex items-center gap-3 px-5 py-3.5"><span className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700"><SocialPlatformIcon platform={account.platform} size={18}/></span><div className="min-w-0"><p className="truncate text-sm font-semibold text-slate-800">{account.account_name || account.username || account.platform}</p><p className="mt-0.5 text-xs capitalize text-slate-500">{account.platform}</p></div><span className="ml-auto h-2 w-2 rounded-full bg-emerald-500"/></div>)}
                {!connectedAccounts.length && <p className="px-5 py-8 text-sm text-slate-500">No connected channels yet.</p>}
              </div>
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

function StatusPill({ status }: { status: string }) {
  const labels: Record<string, string> = {
    draft: "Draft",
    queued: "Scheduled",
    published: "Published",
    failed: "Failed",
    publishing: "Publishing",
  };
  return <span className="inline-flex w-fit items-center rounded-full border border-white/[0.07] bg-white/[0.035] px-2.5 py-1 text-[10px] font-semibold capitalize text-white/45">{labels[status] || status}</span>;
}

function MetricCard({ label, value, href, accent }: { label: string; value: string; href: string; accent: "violet"|"cyan"|"pink"|"amber" }) {
  const styles = {
    violet: { icon: "✎", tone: "violet", detail: "Ready to refine" },
    cyan: { icon: "▦", tone: "blue", detail: "Queued for publishing" },
    pink: { icon: "↗", tone: "teal", detail: "Published destinations" },
    amber: { icon: "!", tone: "coral", detail: "Failed destinations" },
  }[accent];
  return (
    <Link href={href} className={`bm-metric-card bm-metric-card--${styles.tone} group relative flex min-h-[116px] items-center gap-3 overflow-hidden rounded-[20px] border p-4 transition duration-200 hover:-translate-y-0.5 sm:p-5`}>
      <span className="bm-metric-icon flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-xl font-bold" aria-hidden="true">{styles.icon}</span>
      <span className="relative min-w-0 flex-1">
        <span className="block text-xs font-semibold">{label}</span>
        <span className="mt-1 block text-[30px] font-bold leading-none tracking-tight tabular-nums">{value}</span>
        <span className="mt-2 block truncate text-[10px] font-medium">{styles.detail}</span>
      </span>
      <span className="bm-metric-spark" aria-hidden="true"><i/><i/><i/><i/><i/></span>
      <span className="absolute right-3 top-3 text-xs opacity-0 transition group-hover:opacity-70" aria-hidden="true">↗</span>
    </Link>
  );
}

function ActionLink({ href, label, icon }: { href: string; label: string; icon: string }) {
  return <Link href={href} className="group flex items-center gap-3 rounded-2xl border border-white/[0.07] bg-white/[0.025] px-4 py-3.5 text-sm font-semibold text-white/75 transition hover:-translate-y-0.5 hover:border-white/[0.14] hover:bg-white/[0.05]"><span className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/[0.07] text-white/70">{icon}</span>{label}<span className="ml-auto text-white/20 transition group-hover:text-white/60">→</span></Link>;
}

function platformMark(platform: string) {
  if (platform === "instagram") return "◎";
  if (platform === "facebook") return "f";
  if (platform === "linkedin") return "in";
  if (platform === "tiktok") return "♪";
  if (platform === "x") return "𝕏";
  if (platform === "pinterest") return "P";
  if (platform === "bluesky") return "✦";
  return "•";
}
