import { createClient } from "@/lib/supabase/server";
import Link from "next/link";
import { listMyWorkspacesAndBrands, getActiveWorkspace } from "@/lib/workspaces/workspace-service";

type ContentItem = {
  id: string;
  status: string;
  platform: string | null;
  created_at: string;
  published_at: string | null;
};

type SocialAccount = { id: string; platform: string; account_name: string | null; username: string | null; status: string };
type ContentTarget = { status: string; content_id: string; social_account_id: string; published_at: string | null };
type LearningEvent = { event_type: string; feedback_text: string | null; metadata: unknown; created_at: string };

const platformMark = (platform: string) => {
  if (platform === "instagram") return "◎";
  if (platform === "facebook") return "f";
  if (platform === "linkedin") return "in";
  if (platform === "tiktok") return "♪";
  if (platform === "x") return "𝕏";
  return "•";
};

export default async function AnalyticsPage() {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();

  if (!claims?.claims?.sub) {
    return <main className="p-8">Authentication required.</main>;
  }

  const workspaces = await listMyWorkspacesAndBrands();
  const activeWorkspace = await getActiveWorkspace(workspaces);
  const brandIds = (activeWorkspace?.brands ?? []).map((brand) => brand.id);

  const [{ data: items, error }, { data: rawAccounts }, { data: learningRows }] = await Promise.all([
    brandIds.length
      ? supabase.from("content_items").select("id,status,platform,created_at,published_at").in("brand_id", brandIds)
      : Promise.resolve({ data: [], error: null }),
    brandIds.length
      ? supabase.from("social_accounts").select("id,platform,account_name,username,status").in("brand_id", brandIds)
      : Promise.resolve({ data: [] }),
    brandIds.length
      ? supabase.from("brandmind_learning_events").select("event_type,feedback_text,metadata,created_at").in("brand_id", brandIds).order("created_at", { ascending: false }).limit(100)
      : Promise.resolve({ data: [] }),
  ]);

  const all = (items ?? []) as ContentItem[];
  const accounts = (rawAccounts ?? []) as SocialAccount[];
  const contentIds = all.map((item) => item.id);
  const accountIds = accounts.map((account) => account.id);
  const { data: rawTargets } = contentIds.length && accountIds.length
    ? await supabase.from("content_targets").select("status,content_id,social_account_id,published_at").in("content_id", contentIds).in("social_account_id", accountIds)
    : { data: [] };
  const targets = (rawTargets ?? []) as ContentTarget[];
  const learningEvents = (learningRows ?? []) as LearningEvent[];
  const count = (status: string) => all.filter((item) => item.status === status).length;
  const platforms = [...new Set(accounts.map((account) => account.platform))].sort();
  const published = all.filter((item) => item.status === "published");
  const publishedThisMonth = published.filter((item) => {
    const date = item.published_at ? new Date(item.published_at) : null;
    const now = new Date();
    return !!date && date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth();
  }).length;
  const feedbackEvents = learningEvents.filter((event) => event.event_type === "feedback" && typeof event.feedback_text === "string" && event.feedback_text.trim());
  const positiveFeedback = feedbackEvents.filter((event) => {
    const metadata = event.metadata && typeof event.metadata === "object" && !Array.isArray(event.metadata) ? event.metadata as Record<string, unknown> : {};
    return metadata.feedbackCategory === "positive";
  }).length;
  const negativeFeedback = feedbackEvents.filter((event) => {
    const metadata = event.metadata && typeof event.metadata === "object" && !Array.isArray(event.metadata) ? event.metadata as Record<string, unknown> : {};
    return metadata.feedbackCategory === "negative";
  }).length;
  const publishedTargets = targets.filter((target) => target.status === "published").length;
  const failedTargets = targets.filter((target) => target.status === "failed").length;

  return (
    <main className="min-h-[calc(100vh-4.25rem)] bg-[radial-gradient(circle_at_82%_0%,rgba(124,58,237,.13),transparent_30rem),radial-gradient(circle_at_12%_30%,rgba(34,211,238,.06),transparent_25rem)] px-4 py-6 text-white sm:px-6 lg:px-8 lg:py-8">
      <div className="mx-auto max-w-[1480px]">
        <header className="relative overflow-hidden rounded-[30px] border border-white/[0.09] bg-[linear-gradient(135deg,rgba(124,58,237,.18),rgba(255,255,255,.035)_45%,rgba(34,211,238,.08))] p-6 shadow-[0_28px_90px_rgba(0,0,0,.22)] sm:p-8">
          <div className="absolute -right-20 -top-28 h-72 w-72 rounded-full bg-violet-400/15 blur-3xl" />
          <div className="absolute -bottom-36 left-1/3 h-72 w-72 rounded-full bg-cyan-300/10 blur-3xl" />
          <div className="relative flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/35">Performance intelligence</p>
              <h1 className="mt-2 text-3xl font-semibold tracking-[-0.045em] sm:text-4xl">Analytics</h1>
              <p className="mt-3 max-w-2xl text-sm leading-6 text-white/45">
                Understand what BrandMind has published and build toward deeper provider performance intelligence.
              </p>
            </div>
            <Link href="/dashboard/content" className="inline-flex rounded-xl border border-white/10 bg-white/[0.05] px-4 py-2.5 text-sm font-semibold text-white/70 transition hover:bg-white/[0.09] hover:text-white">
              Open library →
            </Link>
          </div>
        </header>

        {error ? (
          <div className="mt-6 rounded-2xl border border-red-300/15 bg-red-300/[0.05] p-5 text-sm text-red-200">
            Could not load analytics data.
          </div>
        ) : (
          <>
            <section className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <MetricCard label="Total content" value={all.length} detail="Created in this workspace" />
              <MetricCard label="Drafts" value={count("draft")} detail="Still in the creation flow" />
              <MetricCard label="Scheduled" value={count("scheduled")} detail="Queued for publishing" />
              <MetricCard label="Published" value={count("published")} detail={`${publishedThisMonth} published this month`} />
            </section>

            <section className="mt-6 grid gap-5 xl:grid-cols-[1.25fr_.75fr]">
              <div className="rounded-[26px] border border-white/[0.08] bg-white/[0.025] p-6 shadow-[0_22px_70px_rgba(0,0,0,.14)]">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/25">Publishing footprint</p>
                    <h2 className="mt-1 text-xl font-semibold">Channels in use</h2>
                  </div>
                  <span className="rounded-full border border-white/10 bg-white/[0.05] px-3 py-1.5 text-xs font-semibold text-white/50">{platforms.length} channels</span>
                </div>

                {platforms.length ? (
                  <div className="mt-6 grid gap-3 sm:grid-cols-2">
                    {platforms.map((platform) => {
                      const platformAccounts = accounts.filter((account) => account.platform === platform);
                      const platformTargets = targets.filter((target) => platformAccounts.some((account) => account.id === target.social_account_id));
                      const total = platformTargets.length;
                      const publishedCount = platformTargets.filter((target) => target.status === "published").length;
                      const failedCount = platformTargets.filter((target) => target.status === "failed").length;
                      return (
                        <div key={platform} className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-4 transition hover:border-white/[0.13] hover:bg-white/[0.04]">
                          <div className="flex items-center gap-3">
                            <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-gradient-to-br from-violet-300/15 to-cyan-300/10 text-xs font-bold text-white/80">{platformMark(platform)}</span>
                            <div className="min-w-0">
                              <p className="font-semibold capitalize text-white/80">{platform}</p>
                              <p className="text-xs text-white/30">{platformAccounts.length} connected account{platformAccounts.length === 1 ? "" : "s"}</p>
                            </div>
                          </div>
                          <div className="mt-4 space-y-2 text-xs">
                            <div className="flex items-center justify-between">
                              <span className="text-white/30">Destinations</span>
                              <span className="font-semibold text-white/65">{total}</span>
                            </div>
                            <div className="flex items-center justify-between">
                              <span className="text-white/30">Published</span>
                              <span className="font-semibold text-white/65">{publishedCount}</span>
                            </div>
                            <div className="flex items-center justify-between">
                              <span className="text-white/30">Failed</span>
                              <span className={failedCount ? "font-semibold text-red-200" : "font-semibold text-white/45"}>{failedCount}</span>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="mt-5 rounded-2xl border border-dashed border-white/10 bg-white/[0.02] p-8 text-center">
                    <p className="font-semibold text-white/70">No publishing data yet</p>
                    <p className="mt-1 text-sm text-white/30">Create and publish content to start building your performance history.</p>
                  </div>
                )}
              </div>

              <div className="rounded-[26px] border border-white/[0.08] bg-[linear-gradient(145deg,rgba(124,58,237,.10),rgba(255,255,255,.025))] p-6 shadow-[0_22px_70px_rgba(0,0,0,.14)]">
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-violet-200/35">Learning layer</p>
                <h2 className="mt-2 text-xl font-semibold">Draft feedback signals</h2>
                <p className="mt-3 text-sm leading-6 text-white/40">
                  Explicit feedback from Content Studio is stored separately from approved brand knowledge and can guide future local generation.
                </p>
                <div className="mt-5 grid grid-cols-2 gap-3">
                  <div className="rounded-2xl border border-emerald-300/10 bg-emerald-300/[0.04] p-4">
                    <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-emerald-100/40">Useful</p>
                    <p className="mt-2 text-2xl font-semibold text-emerald-100/85">{positiveFeedback}</p>
                  </div>
                  <div className="rounded-2xl border border-amber-300/10 bg-amber-300/[0.04] p-4">
                    <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-amber-100/40">Needs work</p>
                    <p className="mt-2 text-2xl font-semibold text-amber-100/85">{negativeFeedback}</p>
                  </div>
                </div>
                <div className="mt-4 space-y-2">
                  <div className="flex items-center justify-between rounded-xl border border-white/[0.06] bg-black/10 px-3 py-2.5 text-xs">
                    <span className="text-white/45">Published destinations</span>
                    <span className="font-semibold text-white/75">{publishedTargets}</span>
                  </div>
                  <div className="flex items-center justify-between rounded-xl border border-white/[0.06] bg-black/10 px-3 py-2.5 text-xs">
                    <span className="text-white/45">Failed destinations</span>
                    <span className="font-semibold text-white/75">{failedTargets}</span>
                  </div>
                  <p className="text-[10px] leading-4 text-white/25">Feedback counts use the 100 most recent learning events. Social-platform impressions and engagement are not yet connected.</p>
                </div>
              </div>
            </section>

            <section className="mt-6 rounded-[26px] border border-white/[0.08] bg-white/[0.025] p-6">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/25">Data boundary</p>
                  <h2 className="mt-1 text-xl font-semibold">What this view knows today</h2>
                </div>
                <span className="text-xs text-white/25">No invented performance metrics</span>
              </div>
              <div className="mt-5 grid gap-3 md:grid-cols-3">
                <Info label="Content state" value="Available" />
                <Info label="Provider performance" value="Not connected yet" />
                <Info label="Workspace scope" value={activeWorkspace?.name ?? "No workspace"} />
              </div>
            </section>
          </>
        )}
      </div>
    </main>
  );
}

function MetricCard({ label, value, detail }: { label: string; value: number; detail: string }) {
  return (
    <div className="relative overflow-hidden rounded-[22px] border border-white/[0.08] bg-white/[0.025] p-5 shadow-[0_18px_50px_rgba(0,0,0,.12)]">
      <div className="absolute -right-8 -top-8 h-24 w-24 rounded-full bg-violet-400/8 blur-2xl" />
      <p className="relative text-[10px] font-bold uppercase tracking-[0.18em] text-white/25">{label}</p>
      <p className="relative mt-3 text-3xl font-semibold tracking-[-0.04em]">{value}</p>
      <p className="relative mt-2 text-xs text-white/30">{detail}</p>
    </div>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-white/[0.07] bg-white/[0.025] px-4 py-3">
      <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-white/25">{label}</p>
      <p className="mt-1 text-sm font-semibold text-white/65">{value}</p>
    </div>
  );
}
