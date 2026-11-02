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
  const activityDays = Array.from({ length: 7 }, (_, index) => {
    const date = new Date();
    date.setHours(0, 0, 0, 0);
    date.setDate(date.getDate() - (6 - index));
    const key = date.toDateString();
    return {
      label: date.toLocaleDateString("en-UG", { month: "short", day: "numeric" }),
      published: targetRows.filter((target) => target.status === "published" && target.published_at && new Date(target.published_at).toDateString() === key).length,
      scheduled: targetRows.filter((target) => target.scheduled_at && new Date(target.scheduled_at).toDateString() === key).length,
    };
  });
  const activityMax = Math.max(1, ...activityDays.flatMap((day) => [day.published, day.scheduled]));
  const chartPoints = (key: "published" | "scheduled") => activityDays.map((day, index) => {
    const x = 12 + index * 96;
    const y = 104 - (day[key] / activityMax) * 82;
    return `${x},${y}`;
  }).join(" ");

  return (
    <div className="bm-dashboard-v3 mx-auto w-full max-w-[1600px] px-5 py-7 sm:px-7 lg:px-10 lg:py-9">
      <section className="bm-welcome-banner relative mt-1 overflow-hidden rounded-[26px] border border-white/80 px-5 py-6 shadow-sm sm:px-7 lg:px-8">
        <div className="pointer-events-none absolute -right-10 -top-16 h-56 w-56 rounded-full bg-violet-200/50 blur-3xl" aria-hidden="true" />
        <div className="pointer-events-none absolute right-[23%] top-0 h-40 w-40 rounded-full bg-sky-200/50 blur-3xl" aria-hidden="true" />
        <div className="relative flex flex-col gap-5 xl:flex-row xl:items-center xl:justify-between">
          <div className="min-w-0">
            <p className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[.16em] text-blue-600"><span className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-blue-100 text-sm">▥</span>{new Intl.DateTimeFormat("en-UG",{weekday:"long",month:"short",day:"numeric",year:"numeric"}).format(new Date())}</p>
            <h1 className="mt-3 text-3xl font-bold tracking-tight text-slate-950 sm:text-[38px]">Your social workspace <span aria-hidden="true">✨</span></h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">Plan, create and manage content across your connected social channels.</p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Link href="/dashboard/calendar" className="inline-flex h-11 items-center justify-center rounded-xl border border-white/90 bg-white/80 px-4 text-sm font-semibold text-slate-700 shadow-sm hover:bg-white">View calendar</Link>
            <Link href="/dashboard/content-studio" className="bm-welcome-create inline-flex h-11 items-center justify-center gap-2 rounded-xl px-5 text-sm font-bold text-white"><span className="text-lg leading-none" aria-hidden="true">＋</span>Create Post</Link>
          </div>
        </div>
        <div className="relative mt-5 flex flex-wrap gap-2">
          <span className="bm-welcome-chip">{brands.length} {brands.length===1?"brand":"brands"}</span>
          <span className="bm-welcome-chip">{connectedAccounts.length} connected {connectedAccounts.length===1?"channel":"channels"}</span>
          <span className="bm-welcome-chip">{scheduled} scheduled {scheduled===1?"post":"posts"}</span>
        </div>
      </section>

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
          <section aria-label="Publishing metrics" className="bm-metric-grid mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <MetricCard label="Drafts" value={String(drafts)} href="/dashboard/content?status=draft" accent="violet" />
            <MetricCard label="Scheduled posts" value={String(scheduled)} href="/dashboard/calendar" accent="cyan" />
            <MetricCard label="Published posts" value={String(published)} href="/dashboard/content?status=published" accent="pink" />
            <MetricCard label="Needs attention" value={String(failed)} href="/dashboard/content?status=failed" accent="amber" />
          </section>

          <section className="bm-performance-row mt-5 grid gap-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(320px,.9fr)]">
            <article className="bm-performance-panel overflow-hidden rounded-2xl border border-slate-200 bg-white">
              <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 sm:px-6">
                <div><h2 className="text-base font-bold text-slate-900">Publishing performance</h2><p className="mt-1 text-xs text-slate-500">Scheduled and published destinations · last 7 days</p></div>
                <Link href="/dashboard/analytics" className="text-sm font-semibold text-blue-600">Analytics ↗</Link>
              </div>
              <div className="px-4 pb-3 pt-4 sm:px-6">
                <div className="bm-performance-chart" role="img" aria-label="Line chart showing scheduled and published destinations over the last seven days">
                  <div className="bm-chart-ylabels" aria-hidden="true"><span>{activityMax}</span><span>{Math.ceil(activityMax/2)}</span><span>0</span></div>
                  <svg viewBox="0 0 600 125" preserveAspectRatio="none" aria-hidden="true">
                    <defs><linearGradient id="bm-published-fill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#2878ff" stopOpacity=".23"/><stop offset="100%" stopColor="#2878ff" stopOpacity="0"/></linearGradient></defs>
                    <path d="M12 22 H588 M12 63 H588 M12 104 H588" stroke="#e8eef9" strokeWidth="1" strokeDasharray="3 4" fill="none"/>
                    <polyline points={chartPoints("scheduled")} fill="none" stroke="#9a6bff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke"/>
                    <polyline points={chartPoints("published")} fill="none" stroke="#2878ff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke"/>
                  </svg>
                </div>
                <div className="bm-chart-xlabels">{activityDays.map((day) => <span key={day.label}>{day.label}</span>)}</div>
                <div className="mt-4 flex flex-wrap gap-4 text-[11px] font-medium text-slate-500"><span className="inline-flex items-center gap-2"><i className="bm-chart-legend-dot bm-chart-legend-dot--blue"/>Published destinations</span><span className="inline-flex items-center gap-2"><i className="bm-chart-legend-dot bm-chart-legend-dot--violet"/>Scheduled destinations</span></div>
              </div>
              <p className="border-t border-slate-100 px-5 py-3 text-[10px] text-slate-400 sm:px-6">Counts come from saved publishing destinations, not social reach or engagement metrics.</p>
            </article>
            <article className="bm-performance-panel overflow-hidden rounded-2xl border border-slate-200 bg-white">
              <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4"><div><h2 className="text-base font-bold text-slate-900">Upcoming posts</h2><p className="mt-1 text-xs text-slate-500">Next items in your queue</p></div><Link href="/dashboard/calendar" className="text-sm font-semibold text-blue-600">View all</Link></div>
              {!upcoming.length ? <div className="px-5 py-10 text-center"><span className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-lg text-blue-600">◷</span><p className="mt-3 text-sm font-semibold text-slate-800">No upcoming posts</p><p className="mt-1 text-xs text-slate-500">Schedule content to see it here.</p><Link href="/dashboard/content-studio" className="mt-3 inline-flex text-xs font-semibold text-blue-600">Create a post →</Link></div> : <div className="divide-y divide-slate-100">{upcoming.map((target) => { const content = contentById.get(target.content_id); const account = accountById.get(target.social_account_id); return <div key={target.id} className="flex items-center gap-3 px-4 py-3.5"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-100 bg-slate-50 text-slate-700"><SocialPlatformIcon platform={account?.platform || ""} size={19}/></span><div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold text-slate-800">{content?.title || "Untitled content"}</p><p className="mt-1 truncate text-[11px] text-slate-500">{account?.platform || "Social channel"} · {formatDate(target.scheduled_at)}</p></div><span className="rounded-full bg-blue-50 px-2 py-1 text-[10px] font-semibold text-blue-700">Queued</span></div>; })}</div>}
            </article>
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
                <ActionLink href="/dashboard/ideas" label="Plan ideas" icon="✳" />
                <ActionLink href="/dashboard/content-studio" label="Create content" icon="✦" />
                <ActionLink href="/dashboard/calendar" label="Schedule a post" icon="◷" />
                <ActionLink href="/dashboard/social-accounts" label="Manage channels" icon="◎" />
                <ActionLink href="/dashboard/analytics" label="View analytics" icon="↗" />
              </div>
              <div className="mx-4 mb-4 rounded-xl bg-indigo-50 p-4"><p className="text-xs font-semibold text-[#3157D5]">Your workspace</p><p className="mt-1 text-sm font-bold text-slate-900">{activeWorkspace?.name ?? "Workspace"}</p><p className="mt-1 text-xs text-slate-500">{brands.length} brand{brands.length === 1 ? "" : "s"} · {connectedAccounts.length} connected channel{connectedAccounts.length === 1 ? "" : "s"}</p></div>
            </div>
          </section>

          <section aria-label="Planning and creative workflow" className="mt-6 grid gap-4 lg:grid-cols-3">
        <Link href="/dashboard/ideas" className="group rounded-2xl border border-violet-200 bg-gradient-to-br from-violet-100 via-white to-indigo-50 p-5 shadow-sm transition hover:border-violet-400 hover:shadow-md">
          <span className="text-xs font-bold uppercase tracking-widest text-violet-700">Plan Studio</span>
          <h2 className="mt-2 text-xl font-bold text-slate-900">Turn ideas into a plan</h2>
          <p className="mt-2 text-sm text-slate-600">Open your planning canvas to organize campaigns and develop content ideas.</p>
          <span className="mt-4 inline-flex text-sm font-semibold text-violet-700">Open planning canvas →</span>
        </Link>
        <Link href="/dashboard/content-studio" className="group rounded-2xl border border-blue-100 bg-white p-5 shadow-sm transition hover:border-blue-300 hover:shadow-md">
          <span className="text-xs font-bold uppercase tracking-widest text-blue-700">Create</span>
          <h2 className="mt-2 text-xl font-bold text-slate-900">Prepare your next post</h2>
          <p className="mt-2 text-sm text-slate-600">Write, upload media and select your connected publishing destinations.</p>
          <span className="mt-4 inline-flex text-sm font-semibold text-blue-700">Open content studio →</span>
        </Link>
        <Link href="/dashboard/calendar" className="group rounded-2xl border border-fuchsia-100 bg-white p-5 shadow-sm transition hover:border-fuchsia-300 hover:shadow-md">
          <span className="text-xs font-bold uppercase tracking-widest text-fuchsia-700">Calendar</span>
          <h2 className="mt-2 text-xl font-bold text-slate-900">See what's coming up</h2>
          <p className="mt-2 text-sm text-slate-600">Review your real scheduled posts and publishing timeline.</p>
          <span className="mt-4 inline-flex text-sm font-semibold text-fuchsia-700">Open calendar →</span>
        </Link>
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
