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
    <div className="relative min-h-[calc(100vh-4.25rem)] overflow-hidden px-4 py-6 sm:px-6 lg:px-10 lg:py-8">
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute -right-40 -top-40 h-[34rem] w-[34rem] rounded-full bg-violet-500/[0.07] blur-3xl" />
        <div className="absolute -bottom-40 left-1/3 h-[28rem] w-[28rem] rounded-full bg-cyan-400/[0.035] blur-3xl" />
      </div>

      <div className="bm-home-choreography relative mx-auto max-w-[1480px]">
        <section className="bm-home-hero bm-reveal relative overflow-hidden rounded-[30px] border border-white/[0.09] bg-gradient-to-br from-white/[0.075] via-white/[0.035] to-violet-500/[0.035] p-6 shadow-[0_30px_90px_rgba(0,0,0,.28)] sm:p-8 lg:p-10">
          <div className="pointer-events-none absolute -right-20 -top-28 h-72 w-72 rounded-full bg-violet-400/[0.09] blur-3xl" />
          <div className="relative z-10 max-w-3xl">
            <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.24em] text-violet-200/65">
              <span className="h-1.5 w-1.5 rounded-full bg-violet-300 shadow-[0_0_12px_rgba(196,181,253,.9)]" />
              {activeWorkspace?.name ?? "Workspace"}
            </div>
            <h1 className="mt-4 text-[2.7rem] font-semibold leading-[1.02] tracking-[-0.055em] text-white sm:text-5xl lg:text-[4.25rem]">
              Your social workspace.
            </h1>
            <p className="mt-5 max-w-2xl text-sm leading-6 text-white/45 sm:text-[15px]">
              Create, schedule and track every channel in one place.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link href="/dashboard/content-studio" className="bm-action-primary rounded-2xl bg-white px-5 py-3 text-sm font-bold text-zinc-950 shadow-[0_12px_35px_rgba(255,255,255,.09)] transition hover:-translate-y-0.5 hover:bg-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-300">
                + Create content
              </Link>
              <Link href="/dashboard/calendar" className="rounded-2xl border border-white/[0.10] bg-white/[0.035] px-5 py-3 text-sm font-semibold text-white/75 transition hover:border-white/[0.16] hover:bg-white/[0.07] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-300">
                Open calendar <span className="ml-1 text-white/35">→</span>
              </Link>
            </div>
          </div>
          <div className="bm-home-orbit pointer-events-none absolute bottom-[-5rem] right-[-2rem] hidden h-72 w-72 rounded-full border border-white/[0.05] lg:block" aria-hidden="true">
            <div className="bm-home-orbit-ring absolute inset-8 rounded-full border border-violet-300/[0.08]" />
            <div className="bm-home-orbit-core absolute inset-20 rounded-full bg-gradient-to-br from-violet-300/20 via-fuchsia-300/10 to-cyan-200/10 blur-2xl" />
            <span className="bm-home-orbit-node node-one"><SocialPlatformIcon platform="instagram" size={22} /></span><span className="bm-home-orbit-node node-two"><SocialPlatformIcon platform="linkedin" size={22} /></span><span className="bm-home-orbit-node node-three"><SocialPlatformIcon platform="tiktok" size={22} /></span>
          </div>
        </section>

        {brands.length === 0 ? (
          <section className="mt-5 rounded-[26px] border border-white/[0.08] bg-white/[0.025] p-7 shadow-[0_20px_60px_rgba(0,0,0,.16)] sm:p-8">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-violet-300/10 text-violet-200">◇</div>
            <p className="mt-6 text-[10px] font-bold uppercase tracking-[0.2em] text-white/30">Step 1 of 3</p>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight text-white">Start by adding your first brand.</h2>
            <p className="mt-3 max-w-xl text-sm leading-6 text-white/40">
              Add a brand name to get started. You can fill in its voice, identity and other details later.
            </p>
            <Link href="/dashboard/brands" className="mt-6 inline-flex rounded-2xl bg-white px-5 py-3 text-sm font-bold text-zinc-950 transition hover:bg-zinc-100">
              Create your first brand →
            </Link>
          </section>
        ) : connectedAccounts.length === 0 ? (
          <section className="mt-5 grid gap-5 lg:grid-cols-[1.4fr_.7fr]">
            <div className="rounded-[26px] border border-white/[0.08] bg-white/[0.025] p-7 shadow-[0_20px_60px_rgba(0,0,0,.16)] sm:p-8">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-violet-300/10 text-violet-200">◎</div>
              <p className="mt-6 text-[10px] font-bold uppercase tracking-[0.2em] text-white/30">Step 2 of 3</p>
              <h2 className="mt-2 text-2xl font-semibold tracking-tight text-white">Connect your publishing channels.</h2>
              <p className="mt-3 max-w-xl text-sm leading-6 text-white/40">
                Your workspace is ready. Connect the social accounts this team manages and BrandMind can start preparing and publishing content.
              </p>
              <Link href="/dashboard/social-accounts" className="mt-6 inline-flex rounded-2xl bg-white px-5 py-3 text-sm font-bold text-zinc-950 transition hover:bg-zinc-100">
                Connect social accounts →
              </Link>
            </div>
            <div className="rounded-[26px] border border-white/[0.08] bg-white/[0.025] p-7 sm:p-8">
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/30">Workspace</p>
              <p className="mt-3 text-2xl font-semibold text-white">{activeWorkspace?.name ?? "Workspace"}</p>
              <div className="mt-5 flex items-center justify-between border-t border-white/[0.07] pt-4 text-sm">
                <span className="text-white/35">Brands</span>
                <span className="font-semibold text-white/75">{brands.length}</span>
              </div>
            </div>
          </section>
        ) : items.length === 0 ? (
          <section className="mt-5 rounded-[26px] border border-white/[0.08] bg-white/[0.025] p-7 shadow-[0_20px_60px_rgba(0,0,0,.16)] sm:p-8">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-cyan-300/10 text-cyan-200">✦</div>
            <p className="mt-6 text-[10px] font-bold uppercase tracking-[0.2em] text-white/30">Step 3 of 3</p>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight text-white">Your channels are ready. Create your first post.</h2>
            <p className="mt-3 max-w-xl text-sm leading-6 text-white/40">
              Choose a brand, draft your message, select the accounts you want to publish to, then publish or schedule when you are ready.
            </p>
            <Link href="/dashboard/content-studio" className="mt-6 inline-flex rounded-2xl bg-white px-5 py-3 text-sm font-bold text-zinc-950 transition hover:bg-zinc-100">
              Create your first post →
            </Link>
          </section>
        ) : (
          <>
            <section className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <MetricCard label="Drafts" value={String(drafts)} href="/dashboard/content?status=draft" accent="violet" />
              <MetricCard label="Scheduled" value={String(scheduled)} href="/dashboard/calendar" accent="cyan" />
              <MetricCard label="Published" value={String(published)} href="/dashboard/content?status=published" accent="pink" />
              <MetricCard label="Needs attention" value={String(failed)} href="/dashboard/content?status=failed" accent="amber" />
            </section>

            <section className="mt-5 grid gap-5 xl:grid-cols-[1.45fr_.7fr]">
              <div className="rounded-[26px] border border-white/[0.08] bg-white/[0.025] p-6 shadow-[0_20px_60px_rgba(0,0,0,.14)] sm:p-7">
                <div className="flex items-end justify-between gap-4">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/30">Upcoming</p>
                    <h2 className="mt-2 text-2xl font-semibold tracking-tight">Next to publish</h2>
                  </div>
                  <Link href="/dashboard/calendar" className="text-xs font-semibold text-white/35 transition hover:text-white">Calendar →</Link>
                </div>
                <div className="mt-6 space-y-2">
                  {!upcoming.length ? (
                    <div className="rounded-2xl border border-dashed border-white/10 bg-black/10 p-7 text-center">
                      <p className="text-sm font-semibold text-white/60">Your queue is clear.</p>
                      <p className="mt-1 text-xs text-white/30">Create and schedule the next piece of content.</p>
                    </div>
                  ) : upcoming.map((target) => {
                    const content = contentById.get(target.content_id);
                    const account = accountById.get(target.social_account_id);
                    return (
                      <div key={target.id} className="group flex flex-col gap-3 rounded-2xl border border-white/[0.065] bg-black/10 p-4 transition hover:border-white/[0.13] hover:bg-white/[0.035] sm:flex-row sm:items-center sm:justify-between">
                        <div className="flex min-w-0 items-center gap-3">
                          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/[0.055] text-xs font-bold text-white/65"><SocialPlatformIcon platform={account?.platform || ""} size={20} /></span>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-white/85">{content?.title || "Untitled content"}</p>
                            <p className="mt-1 truncate text-xs text-white/30">{account?.account_name || account?.username || "Connected account"} · {account?.platform || "destination"}</p>
                          </div>
                        </div>
                        <time className="shrink-0 rounded-full border border-white/[0.07] bg-white/[0.035] px-3 py-1.5 text-xs font-semibold text-white/55">{formatDate(target.scheduled_at)}</time>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-[26px] border border-white/[0.08] bg-white/[0.025] p-6 shadow-[0_20px_60px_rgba(0,0,0,.14)] sm:p-7">
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/30">Quick actions</p>
                <div className="mt-5 grid gap-2">
                  <ActionLink href="/dashboard/content-studio" label="Create content" icon="✦" />
                  <ActionLink href="/dashboard/calendar" label="Schedule a post" icon="◷" />
                  <ActionLink href="/dashboard/social-accounts" label="Connect social" icon="◎" />
                  <ActionLink href="/dashboard/analytics" label="View analytics" icon="◒" />
                </div>
              </div>
            </section>

            <section className="mt-5 grid gap-5 xl:grid-cols-[1.35fr_.8fr]">
              <div className="rounded-[26px] border border-white/[0.08] bg-white/[0.025] p-6 shadow-[0_20px_60px_rgba(0,0,0,.14)] sm:p-7">
                <div className="flex items-end justify-between gap-4">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/30">Recent content</p>
                    <h2 className="mt-2 text-2xl font-semibold">Latest activity</h2>
                  </div>
                  <Link href="/dashboard/content" className="text-xs font-semibold text-white/35 transition hover:text-white">View all →</Link>
                </div>
                <div className="mt-6 overflow-x-auto bm-scrollbar">
                  {!items.length ? (
                    <div className="rounded-2xl border border-dashed border-white/10 p-7 text-center">
                      <p className="text-sm font-semibold text-white/60">No content yet.</p>
                      <p className="mt-1 text-xs text-white/30">Your created content will appear here.</p>
                    </div>
                  ) : (
                    <div className="min-w-[650px]">
                      <div className="grid grid-cols-[1.7fr_.7fr_.7fr_.8fr] gap-4 border-b border-white/[0.07] px-3 pb-3 text-[9px] font-bold uppercase tracking-[0.16em] text-white/25">
                        <span>Content</span><span>Status</span><span>Updated</span><span>Published</span>
                      </div>
                      {items.slice(0, 6).map((item) => (
                        <div key={item.id} className="grid grid-cols-[1.7fr_.7fr_.7fr_.8fr] gap-4 border-b border-white/[0.055] px-3 py-4 text-sm last:border-0">
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-white/80">{item.title || "Untitled content"}</p>
                            <p className="mt-1 line-clamp-1 text-xs text-white/30">{item.caption}</p>
                          </div>
                          <StatusPill status={item.status} />
                          <span className="text-xs text-white/35">{formatDate(item.updated_at)}</span>
                          <span className="text-xs text-white/35">{item.published_at ? formatDate(item.published_at) : "—"}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="rounded-[26px] border border-white/[0.08] bg-white/[0.025] p-6 shadow-[0_20px_60px_rgba(0,0,0,.14)] sm:p-7">
                <div className="flex items-end justify-between gap-4">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/30">Connected</p>
                    <h2 className="mt-2 text-2xl font-semibold">{connectedAccounts.length} channels</h2>
                  </div>
                  <Link href="/dashboard/social-accounts" className="text-xs font-semibold text-white/35 transition hover:text-white">Manage →</Link>
                </div>
                <div className="mt-5 grid gap-2">
                  {connectedAccounts.slice(0, 7).map((account) => (
                    <div key={account.id} className="flex items-center gap-3 rounded-2xl border border-white/[0.06] bg-black/10 p-3">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/[0.065] text-xs font-bold text-white/75"><SocialPlatformIcon platform={account.platform} size={19} /></span>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold">{account.account_name || account.username || account.platform}</p>
                        <p className="text-[10px] capitalize text-white/30">{account.platform}</p>
                      </div>
                    </div>
                  ))}
                </div>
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
