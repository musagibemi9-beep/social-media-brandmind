import { createClient } from "@/lib/supabase/server";
import Link from "next/link";
import { listMyWorkspacesAndBrands, getActiveWorkspace } from "@/lib/workspaces/workspace-service";

type ContentItem = {
  status: string;
  platform: string | null;
  created_at: string;
  published_at: string | null;
};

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

  const { data: items, error } = brandIds.length
    ? await supabase
        .from("content_items")
        .select("status,platform,created_at,published_at")
        .in("brand_id", brandIds)
    : { data: [], error: null };

  const all = (items ?? []) as ContentItem[];
  const count = (status: string) => all.filter((item) => item.status === status).length;
  const platforms = [...new Set(all.map((item) => item.platform).filter(Boolean))] as string[];
  const published = all.filter((item) => item.status === "published");
  const publishedThisMonth = published.filter((item) => {
    const date = item.published_at ? new Date(item.published_at) : null;
    const now = new Date();
    return !!date && date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth();
  }).length;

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
                      const total = all.filter((item) => item.platform === platform).length;
                      const publishedCount = all.filter((item) => item.platform === platform && item.status === "published").length;
                      return (
                        <div key={platform} className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-4 transition hover:border-white/[0.13] hover:bg-white/[0.04]">
                          <div className="flex items-center gap-3">
                            <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-gradient-to-br from-violet-300/15 to-cyan-300/10 text-xs font-bold text-white/80">{platformMark(platform)}</span>
                            <div className="min-w-0">
                              <p className="font-semibold capitalize text-white/80">{platform}</p>
                              <p className="text-xs text-white/30">{total} content item{total === 1 ? "" : "s"}</p>
                            </div>
                          </div>
                          <div className="mt-4 flex items-end justify-between text-xs">
                            <span className="text-white/30">Published</span>
                            <span className="font-semibold text-white/65">{publishedCount}</span>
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
                <h2 className="mt-2 text-xl font-semibold">From publishing to intelligence</h2>
                <p className="mt-3 text-sm leading-6 text-white/40">
                  BrandMind will eventually connect published posts with provider performance, content characteristics and publishing context so future recommendations can be based on evidence.
                </p>
                <div className="mt-6 space-y-2">
                  {["Publish", "Measure", "Learn", "Improve"].map((step, index) => (
                    <div key={step} className="flex items-center gap-3 rounded-xl border border-white/[0.06] bg-black/10 px-3 py-2.5">
                      <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-white/[0.06] text-[10px] font-bold text-white/45">{index + 1}</span>
                      <span className="text-sm font-medium text-white/65">{step}</span>
                    </div>
                  ))}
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
