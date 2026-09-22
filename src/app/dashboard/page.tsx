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
    <div className="min-h-[calc(100vh-4.5rem)] bg-[radial-gradient(circle_at_75%_0%,rgba(124,58,237,.10),transparent_34rem)] px-4 py-7 sm:px-6 lg:px-10 lg:py-10">
      <div className="mx-auto max-w-[1500px]">
        <section className="bm-glow bm-glass rounded-[28px] p-6 sm:p-8 lg:p-10">
          <div className="relative z-10 flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.24em] text-violet-200/65">Your command center</p>
              <h1 className="mt-3 max-w-3xl text-4xl font-semibold tracking-[-0.045em] text-white sm:text-5xl lg:text-6xl">Create. <span className="text-white/40">Publish.</span> <span className="bg-gradient-to-r from-violet-200 via-fuchsia-200 to-cyan-200 bg-clip-text text-transparent">Grow.</span></h1>
              <p className="mt-4 max-w-2xl text-sm leading-6 text-white/45">Your brands, content, channels and publishing workflow — in one intelligent workspace.</p>
              <div className="mt-7 flex flex-wrap gap-3">
                <Link href="/dashboard/content-studio" className="rounded-2xl bg-white px-5 py-3 text-sm font-bold text-zinc-950 shadow-[0_10px_40px_rgba(255,255,255,.08)] transition hover:-translate-y-0.5">✦ Create content</Link>
                <Link href="/dashboard/calendar" className="rounded-2xl border border-white/10 bg-white/[0.035] px-5 py-3 text-sm font-semibold text-white/80 transition hover:bg-white/[0.07]">View calendar →</Link>
              </div>
            </div>
            <div className="relative hidden h-44 w-44 shrink-0 overflow-hidden rounded-full border border-white/10 shadow-[0_0_90px_rgba(139,92,246,.18)] lg:block">
              <div className="bm-orb absolute inset-[-30%] rounded-full blur-[1px]" />
              <div className="absolute inset-0 rounded-full bg-[radial-gradient(circle_at_35%_30%,rgba(255,255,255,.55),transparent_5%,transparent_28%,rgba(0,0,0,.35)_72%)]" />
            </div>
          </div>
        </section>

        {connectedAccounts.length === 0 ? (
          <section className="mt-5 grid gap-5 lg:grid-cols-[1.5fr_.8fr]">
            <div className="bm-card rounded-[24px] p-7 sm:p-9">
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/30">First activation</p>
              <h2 className="mt-3 text-2xl font-semibold tracking-tight">Connect the channels this workspace manages.</h2>
              <p className="mt-3 max-w-xl text-sm leading-6 text-white/45">BrandMind stays quiet until your workspace has destinations. Connect a channel and the publishing command center becomes active.</p>
              <Link href="/dashboard/social-accounts" className="mt-6 inline-flex rounded-2xl bg-white px-5 py-3 text-sm font-bold text-zinc-950">Connect social accounts</Link>
            </div>
            <div className="bm-card rounded-[24px] p-7">
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/30">Workspace</p>
              <p className="mt-3 text-2xl font-semibold">{activeWorkspace?.name ?? "Workspace"}</p>
              <p className="mt-2 text-sm text-white/40">{brands.length} {brands.length === 1 ? "brand" : "brands"} ready</p>
            </div>
          </section>
        ) : (
          <>
            <section className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <MetricCard label="Drafts" value={String(drafts)} href="/dashboard/content?status=draft" accent="violet" />
              <MetricCard label="Scheduled" value={String(scheduled)} href="/dashboard/calendar" accent="cyan" />
              <MetricCard label="Published" value={String(published)} href="/dashboard/content?status=published" accent="pink" />
              <MetricCard label="Failed" value={String(failed)} href="/dashboard/content?status=failed" accent="amber" />
            </section>

            <section className="mt-5 grid gap-5 xl:grid-cols-[1.55fr_.75fr]">
              <div className="bm-card rounded-[24px] p-6 sm:p-7">
                <div className="flex items-end justify-between gap-4">
                  <div><p className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/30">Publishing queue</p><h2 className="mt-2 text-2xl font-semibold tracking-tight">Next to publish</h2></div>
                  <Link href="/dashboard/calendar" className="text-xs font-semibold text-white/40 hover:text-white">View calendar →</Link>
                </div>
                <div className="mt-6 space-y-2">
                  {!upcoming.length ? (
                    <div className="rounded-2xl border border-dashed border-white/10 bg-white/[0.02] p-6 text-sm text-white/35">Nothing scheduled yet. Create content and schedule it to a connected destination.</div>
                  ) : upcoming.map((target) => {
                    const content = contentById.get(target.content_id);
                    const account = accountById.get(target.social_account_id);
                    return (
                      <div key={target.id} className="flex flex-col justify-between gap-3 rounded-2xl border border-white/[0.07] bg-white/[0.025] p-4 transition hover:border-white/[0.13] hover:bg-white/[0.04] sm:flex-row sm:items-center">
                        <div className="min-w-0"><p className="truncate text-sm font-semibold text-white/90">{content?.title || "Untitled content"}</p><p className="mt-1 text-xs text-white/35">{account?.account_name || account?.username || "Connected account"} · {account?.platform || "destination"}</p></div>
                        <time className="shrink-0 rounded-full bg-white/[0.06] px-3 py-1.5 text-xs font-semibold text-white/65">{formatDate(target.scheduled_at)}</time>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="bm-card rounded-[24px] p-6 sm:p-7">
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/30">Quick actions</p>
                <div className="mt-5 grid gap-2">
                  <ActionLink href="/dashboard/content-studio" label="Create content" icon="✦" />
                  <ActionLink href="/dashboard/calendar" label="Schedule a post" icon="◷" />
                  <ActionLink href="/dashboard/social-accounts" label="Connect social" icon="＋" />
                  <ActionLink href="/dashboard/analytics" label="Open insights" icon="◒" />
                </div>
              </div>
            </section>

            <section className="mt-5 grid gap-5 xl:grid-cols-[1.45fr_.8fr]">
              <div className="bm-card rounded-[24px] p-6 sm:p-7">
                <div className="flex items-end justify-between gap-4"><div><p className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/30">Recent content</p><h2 className="mt-2 text-2xl font-semibold">Latest activity</h2></div><Link href="/dashboard/content" className="text-xs font-semibold text-white/40 hover:text-white">View all →</Link></div>
                <div className="mt-6 overflow-x-auto bm-scrollbar">
                  {!items.length ? <p className="rounded-2xl bg-white/[0.03] p-5 text-sm text-white/35">No content yet. Create your first post.</p> : (
                    <div className="min-w-[620px]">
                      <div className="grid grid-cols-[1.7fr_.7fr_.7fr_.8fr] gap-4 border-b border-white/[0.07] px-3 pb-3 text-[9px] font-bold uppercase tracking-[0.16em] text-white/25"><span>Content</span><span>Status</span><span>Updated</span><span>Published</span></div>
                      {items.slice(0,6).map((item) => (
                        <div key={item.id} className="grid grid-cols-[1.7fr_.7fr_.7fr_.8fr] gap-4 border-b border-white/[0.06] px-3 py-4 text-sm last:border-0">
                          <div><p className="font-semibold text-white/85">{item.title || "Untitled content"}</p><p className="mt-1 line-clamp-1 text-xs text-white/30">{item.caption}</p></div>
                          <span className="capitalize text-white/45">{item.status}</span><span className="text-white/35">{formatDate(item.updated_at)}</span><span className="text-white/35">{item.published_at ? formatDate(item.published_at) : "—"}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="bm-card rounded-[24px] p-6 sm:p-7">
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/30">Channels</p>
                <h2 className="mt-2 text-2xl font-semibold">{connectedAccounts.length} connected</h2>
                <div className="mt-5 grid gap-2">
                  {connectedAccounts.slice(0,7).map((account) => (
                    <div key={account.id} className="flex items-center gap-3 rounded-2xl border border-white/[0.06] bg-white/[0.025] p-3">
                      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/[0.07] text-xs font-bold">{platformMark(account.platform)}</span>
                      <div className="min-w-0"><p className="truncate text-xs font-semibold">{account.account_name || account.username || account.platform}</p><p className="text-[10px] capitalize text-white/30">{account.platform}</p></div>
                    </div>
                  ))}
                </div>
                <Link href="/dashboard/social-accounts" className="mt-4 inline-block text-xs font-semibold text-white/40 hover:text-white">Manage channels →</Link>
              </div>
            </section>
          </>
        )}
      </div>
    </div>
  );
}

function formatDate(value: string | null) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("en-UG", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

function MetricCard({ label, value, href, accent }: { label: string; value: string; href: string; accent: "violet"|"cyan"|"pink"|"amber" }) {
  const glow = { violet: "from-violet-400/20", cyan: "from-cyan-400/20", pink: "from-fuchsia-400/20", amber: "from-amber-300/20" }[accent];
  return <Link href={href} className={`group relative overflow-hidden rounded-[22px] border border-white/[0.08] bg-[#101219] p-5 shadow-[0_12px_40px_rgba(0,0,0,.12)] transition duration-200 hover:-translate-y-0.5 hover:border-white/[0.15]`}><div className={`absolute inset-x-0 top-0 h-24 bg-gradient-to-b ${glow} to-transparent opacity-80`} /><div className="relative"><p className="text-xs font-medium text-white/40">{label}</p><div className="mt-3 flex items-end justify-between"><p className="text-3xl font-semibold tracking-tight">{value}</p><span className="text-[10px] font-bold text-white/25 transition group-hover:text-white/65">OPEN →</span></div></div></Link>;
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
