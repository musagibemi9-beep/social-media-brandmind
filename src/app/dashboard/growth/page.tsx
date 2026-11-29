import Link from "next/link";
import { redirect } from "next/navigation";
import AppIcon from "@/components/app-icon";
import { createClient } from "@/lib/supabase/server";
import { getActiveWorkspace, listMyWorkspacesAndBrands } from "@/lib/workspaces/workspace-service";
import { parseLinkPageItems, topBestTimeSlots, type BestTimeRow } from "@/lib/growth/growth-validation";
import {
  addCompetitor,
  recordCompetitorSnapshot,
  removeCompetitor,
  saveBrandKitPage,
  saveLinkPage,
} from "./actions";

export const dynamic = "force-dynamic";

const STATUS_MESSAGES: Record<string, string> = {
  link_saved: "Link-in-Bio page saved.",
  link_failed: "Could not save Link-in-Bio page.",
  kit_saved: "Public Brand Kit settings saved.",
  kit_failed: "Could not save Brand Kit settings.",
  invalid_slug: "Use a lowercase URL slug with at least 2 characters (letters, numbers, hyphens).",
  slug_taken: "That public slug is already claimed. Choose another.",
  competitor_added: "Competitor added to watchlist.",
  competitor_exists: "That competitor handle is already tracked for this brand.",
  competitor_invalid: "Check the competitor handle, platform, and numeric metrics.",
  competitor_failed: "Could not save competitor record.",
  competitor_removed: "Competitor removed.",
  snapshot_saved: "Competitor benchmark snapshot recorded.",
  snapshot_failed: "Could not record benchmark snapshot.",
};

export default async function GrowthHubPage({
  searchParams,
}: {
  searchParams: Promise<{ brand?: string; status?: string }>;
}) {
  const params = await searchParams;
  const supabase = await createClient();
  const { data: claims, error } = await supabase.auth.getClaims();
  if (error || !claims?.claims?.sub) redirect("/login");

  const workspace = await getActiveWorkspace(await listMyWorkspacesAndBrands());
  const brands = (workspace?.brands ?? []).filter((b) => b.status !== "archived");
  const brand = params.brand
    ? brands.find((b) => b.id === params.brand) ?? null
    : brands[0] ?? null;

  if (!brand) {
    return (
      <main className="min-h-screen bg-slate-50 p-8 text-slate-900">
        <div className="mx-auto max-w-3xl rounded-2xl border border-slate-200 bg-white p-6">
          <h1 className="text-xl font-bold">Growth Pages &amp; Competitors</h1>
          <p className="mt-2 text-sm text-slate-600">
            Create or select a brand first to publish Link-in-Bio pages, share Brand Kits, and track competitors.
          </p>
          <Link href="/dashboard/brands?setup=1" className="mt-4 inline-block rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white">
            Manage brands
          </Link>
        </div>
      </main>
    );
  }

  const [linkRes, kitRes, compRes, bestTimesRes] = await Promise.all([
    supabase
      .from("arstar_link_pages")
      .select("id,slug,title,bio,avatar_url,theme,links,is_public,views")
      .eq("brand_id", brand.id)
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("arstar_brand_kit_pages")
      .select("brand_id,slug,is_public,headline,accent,show_palette,show_voice,show_pillars,views")
      .eq("brand_id", brand.id)
      .maybeSingle(),
    supabase
      .from("arstar_competitors")
      .select("id,platform,handle,display_name,profile_url,followers,posts,last_synced_at")
      .eq("brand_id", brand.id)
      .order("created_at", { ascending: false })
      .limit(40),
    supabase
      .from("arstar_best_times")
      .select("brand_id,platform,dow,hour,published_posts")
      .eq("brand_id", brand.id)
      .order("published_posts", { ascending: false })
      .limit(20),
  ]);

  const competitors = compRes.data ?? [];
  const compIds = competitors.map((c) => c.id);
  const snapshotsRes = compIds.length
    ? await supabase
        .from("arstar_competitor_snapshots")
        .select("id,competitor_id,captured_at,followers,posts,engagement")
        .in("competitor_id", compIds)
        .order("captured_at", { ascending: false })
        .limit(80)
    : { data: [] };

  const snapshotsByCompetitor = new Map<string, typeof snapshotsRes.data>();
  for (const snap of snapshotsRes.data ?? []) {
    const list = snapshotsByCompetitor.get(snap.competitor_id) ?? [];
    if (list.length < 4) list.push(snap);
    snapshotsByCompetitor.set(snap.competitor_id, list);
  }

  const linkPage = linkRes.data;
  const linkTheme =
    linkPage?.theme && typeof linkPage.theme === "object" && !Array.isArray(linkPage.theme)
      ? (linkPage.theme as Record<string, string>)
      : {};
  const linksText = parseLinkPageItems(linkPage?.links)
    .map((l) => [l.label, l.url, l.note].filter(Boolean).join(" | "))
    .join("\n");

  const kitPage = kitRes.data;
  const topSlots = topBestTimeSlots((bestTimesRes.data ?? []) as BestTimeRow[], 5);
  const statusBanner = params.status ? STATUS_MESSAGES[params.status] : null;

  return (
    <main className="ar-growth-page min-h-screen bg-[#f7f8fa] px-4 py-7 text-slate-900 sm:px-7">
      <div className="mx-auto max-w-6xl space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Growth Pages &amp; Competitors</h1>
            <p className="mt-1 text-sm text-slate-600">
              Publish your Link-in-Bio, share a Brand Kit, review best posting slots, and log competitor benchmarks.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href={`/dashboard/analytics?brand=${encodeURIComponent(brand.id)}`} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800">
              <AppIcon name="trending-up" size={14}/> Insights
            </Link>
            <Link href="/dashboard/create" className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white">
              <AppIcon name="sparkles" size={14}/> Idea Bank
            </Link>
          </div>
        </header>

        {brands.length > 1 && (
          <nav aria-label="Choose brand" className="flex flex-wrap gap-2">
            {brands.map((item) => (
              <Link
                key={item.id}
                href={`/dashboard/growth?brand=${encodeURIComponent(item.id)}`}
                className={`rounded-md border px-3 py-1.5 text-xs font-semibold ${item.id === brand.id ? "border-blue-400 bg-blue-50 text-blue-900" : "border-slate-200 bg-white text-slate-700"}`}
              >
                {item.name}
              </Link>
            ))}
          </nav>
        )}

        {statusBanner && (
          <p role="status" className="rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm text-slate-800">
            {statusBanner}
          </p>
        )}

        <div className="grid gap-6 lg:grid-cols-2">
          <section className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold">Public Link-in-Bio</h2>
                <p className="text-xs text-slate-600">
                  {linkPage ? `${linkPage.views.toLocaleString()} public views` : "Create your bio hub URL"}
                </p>
              </div>
              {linkPage?.is_public && (
                <Link href={`/l/${encodeURIComponent(linkPage.slug)}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-800">
                  Open /l/{linkPage.slug} <AppIcon name="external-link" size={12}/>
                </Link>
              )}
            </div>

            <form action={saveLinkPage} className="mt-4 grid gap-3">
              <input type="hidden" name="brandId" value={brand.id} />
              {linkPage?.id && <input type="hidden" name="pageId" value={linkPage.id} />}
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="grid gap-1 text-xs font-semibold">
                  URL slug *
                  <input name="slug" required defaultValue={linkPage?.slug || brand.slug} placeholder="my-brand" className="rounded border border-slate-300 px-3 py-2 text-sm font-normal" />
                </label>
                <label className="grid gap-1 text-xs font-semibold">
                  Display title
                  <input name="title" defaultValue={linkPage?.title || brand.name} maxLength={120} className="rounded border border-slate-300 px-3 py-2 text-sm font-normal" />
                </label>
              </div>
              <label className="grid gap-1 text-xs font-semibold">
                Bio description
                <textarea name="bio" rows={2} defaultValue={linkPage?.bio || ""} maxLength={400} className="rounded border border-slate-300 px-3 py-2 text-sm font-normal" />
              </label>
              <label className="grid gap-1 text-xs font-semibold">
                Avatar image URL (optional https)
                <input name="avatarUrl" defaultValue={linkPage?.avatar_url || ""} placeholder="https://..." className="rounded border border-slate-300 px-3 py-2 text-sm font-normal" />
              </label>
              <label className="grid gap-1 text-xs font-semibold">
                Links (one per line: Label | https://url | optional note)
                <textarea name="linksText" rows={4} defaultValue={linksText} placeholder={"Book consultation | https://example.com/book | 15 min intro\nShop catalog | https://example.com/shop"} className="rounded border border-slate-300 px-3 py-2 font-mono text-xs font-normal" />
              </label>
              <div className="grid grid-cols-3 gap-2">
                <label className="grid gap-1 text-xs font-semibold">Bg<input type="color" name="themeBg" defaultValue={linkTheme.bg || "#0B0614"} className="h-9 w-full rounded border border-slate-300" /></label>
                <label className="grid gap-1 text-xs font-semibold">Text<input type="color" name="themeFg" defaultValue={linkTheme.fg || "#FFFFFF"} className="h-9 w-full rounded border border-slate-300" /></label>
                <label className="grid gap-1 text-xs font-semibold">Accent<input type="color" name="themeAccent" defaultValue={linkTheme.accent || "#FF8A00"} className="h-9 w-full rounded border border-slate-300" /></label>
              </div>
              <label className="flex items-center gap-2 text-xs font-semibold">
                <input type="checkbox" name="isPublic" defaultChecked={linkPage ? linkPage.is_public : true} />
                Publish publicly at /l/[slug]
              </label>
              <button type="submit" className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white">
                <AppIcon name="check" size={14}/> Save Link-in-Bio
              </button>
            </form>
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold">Public Brand Kit</h2>
                <p className="text-xs text-slate-600">
                  {kitPage ? `${kitPage.views.toLocaleString()} public views` : "Share palette, voice & pillars with partners"}
                </p>
              </div>
              {kitPage?.is_public && (
                <Link href={`/kit/${encodeURIComponent(kitPage.slug)}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 rounded-md border border-violet-200 bg-violet-50 px-2.5 py-1 text-xs font-semibold text-violet-800">
                  Open /kit/{kitPage.slug} <AppIcon name="external-link" size={12}/>
                </Link>
              )}
            </div>

            <form action={saveBrandKitPage} className="mt-4 grid gap-3">
              <input type="hidden" name="brandId" value={brand.id} />
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="grid gap-1 text-xs font-semibold">
                  Kit slug *
                  <input name="slug" required defaultValue={kitPage?.slug || `${brand.slug}-kit`} className="rounded border border-slate-300 px-3 py-2 text-sm font-normal" />
                </label>
                <label className="grid gap-1 text-xs font-semibold">
                  Accent color
                  <input type="color" name="accent" defaultValue={kitPage?.accent || "#6500D4"} className="h-10 w-full rounded border border-slate-300" />
                </label>
              </div>
              <label className="grid gap-1 text-xs font-semibold">
                Partner headline
                <input name="headline" defaultValue={kitPage?.headline || ""} maxLength={180} placeholder="Official brand guidelines, colors, and voice" className="rounded border border-slate-300 px-3 py-2 text-sm font-normal" />
              </label>
              <div className="grid gap-2 text-xs font-semibold sm:grid-cols-2">
                <label className="flex items-center gap-2"><input type="checkbox" name="showPalette" defaultChecked={kitPage?.show_palette ?? true} /> Show color palette &amp; fonts</label>
                <label className="flex items-center gap-2"><input type="checkbox" name="showVoice" defaultChecked={kitPage?.show_voice ?? true} /> Show mission &amp; voice</label>
                <label className="flex items-center gap-2"><input type="checkbox" name="showPillars" defaultChecked={kitPage?.show_pillars ?? true} /> Show content pillars</label>
                <label className="flex items-center gap-2"><input type="checkbox" name="isPublic" defaultChecked={kitPage?.is_public ?? false} /> Publish publicly at /kit/[slug]</label>
              </div>
              <button type="submit" className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white">
                <AppIcon name="check" size={14}/> Save Brand Kit
              </button>
            </form>

            <div className="mt-6 border-t border-slate-100 pt-4">
              <h3 className="text-sm font-bold text-slate-900">Best Posting Times (Historical 180 days)</h3>
              {topSlots.length ? (
                <ul className="mt-2 space-y-1.5 text-xs">
                  {topSlots.map((slot) => (
                    <li key={`${slot.platform}-${slot.dow}-${slot.hour}`} className="flex items-center justify-between rounded bg-slate-50 px-3 py-2">
                      <span className="font-semibold capitalize">{slot.platform} · {slot.label}</span>
                      <span className="text-slate-600">{slot.published_posts} posts</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-1 text-xs text-slate-500">No published post history yet for this brand.</p>
              )}
            </div>
          </section>
        </div>

        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold">Competitor Watchlist &amp; Snapshots</h2>
              <p className="text-xs text-slate-600">Track verified public handles and log periodic follower/post benchmarks.</p>
            </div>
          </div>

          <form action={addCompetitor} className="mt-4 grid gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 sm:grid-cols-6">
            <input type="hidden" name="brandId" value={brand.id} />
            <label className="grid gap-1 text-xs font-semibold">
              Platform
              <select name="platform" className="rounded border border-slate-300 bg-white px-2 py-2 text-xs font-normal">
                <option value="instagram">Instagram</option>
                <option value="facebook">Facebook</option>
                <option value="linkedin">LinkedIn</option>
                <option value="bluesky">Bluesky</option>
                <option value="tiktok">TikTok</option>
                <option value="youtube">YouTube</option>
              </select>
            </label>
            <label className="grid gap-1 text-xs font-semibold">
              Handle *
              <input name="handle" required placeholder="@competitor" className="rounded border border-slate-300 bg-white px-2 py-2 text-xs font-normal" />
            </label>
            <label className="grid gap-1 text-xs font-semibold">
              Name
              <input name="displayName" placeholder="Brand name" className="rounded border border-slate-300 bg-white px-2 py-2 text-xs font-normal" />
            </label>
            <label className="grid gap-1 text-xs font-semibold">
              Profile URL
              <input name="profileUrl" placeholder="https://..." className="rounded border border-slate-300 bg-white px-2 py-2 text-xs font-normal" />
            </label>
            <label className="grid gap-1 text-xs font-semibold">
              Followers
              <input name="followers" type="number" min={0} placeholder="Optional" className="rounded border border-slate-300 bg-white px-2 py-2 text-xs font-normal" />
            </label>
            <div className="flex items-end">
              <button type="submit" className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white">
                <AppIcon name="plus" size={13}/> Add competitor
              </button>
            </div>
          </form>

          {competitors.length ? (
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              {competitors.map((comp) => {
                const snaps = snapshotsByCompetitor.get(comp.id) ?? [];
                return (
                  <article key={comp.id} className="rounded-lg border border-slate-200 p-4 text-sm">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{comp.platform}</span>
                        <h3 className="font-bold">{comp.display_name || `@${comp.handle}`}</h3>
                        <p className="text-xs text-slate-500">@{comp.handle}</p>
                      </div>
                      <form action={removeCompetitor}>
                        <input type="hidden" name="brandId" value={brand.id} />
                        <input type="hidden" name="competitorId" value={comp.id} />
                        <button type="submit" className="text-xs text-rose-700 underline">Remove</button>
                      </form>
                    </div>
                    <div className="mt-2 flex gap-4 text-xs text-slate-700">
                      <span>Followers: <strong>{comp.followers !== null ? comp.followers.toLocaleString() : "—"}</strong></span>
                      <span>Posts: <strong>{comp.posts !== null ? comp.posts.toLocaleString() : "—"}</strong></span>
                    </div>
                    {snaps.length > 0 && (
                      <ul className="mt-2 space-y-1 border-t border-slate-100 pt-2 text-[11px] text-slate-600">
                        {snaps.map((s) => (
                          <li key={s.id}>
                            {new Date(s.captured_at).toLocaleDateString("en-GB")} · {s.followers !== null ? `${s.followers.toLocaleString()} followers` : "—"} {s.posts !== null ? `· ${s.posts.toLocaleString()} posts` : ""} {s.engagement !== null ? `· ${s.engagement}% eng` : ""}
                          </li>
                        ))}
                      </ul>
                    )}
                    <form action={recordCompetitorSnapshot} className="mt-3 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                      <input type="hidden" name="brandId" value={brand.id} />
                      <input type="hidden" name="competitorId" value={comp.id} />
                      <input name="followers" type="number" min={0} placeholder="Followers" className="w-24 rounded border border-slate-300 px-2 py-1 text-xs" />
                      <input name="posts" type="number" min={0} placeholder="Posts" className="w-20 rounded border border-slate-300 px-2 py-1 text-xs" />
                      <input name="engagement" type="number" step="0.01" min={0} placeholder="Eng %" className="w-20 rounded border border-slate-300 px-2 py-1 text-xs" />
                      <button type="submit" className="rounded border border-slate-300 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-800 hover:bg-slate-100">
                        Log snapshot
                      </button>
                    </form>
                  </article>
                );
              })}
            </div>
          ) : (
            <p className="mt-4 text-sm text-slate-500">No competitors tracked yet for {brand.name}.</p>
          )}
        </section>
      </div>
    </main>
  );
}
