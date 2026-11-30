import PostCardMedia from "@/components/post-card-media";
import SafeImage from "@/components/safe-image";
import { groupPostsByDay } from "@/lib/content/group-posts-by-day";
import { createClient } from "@/lib/supabase/server";
import Link from "next/link";
import AppIcon from "@/components/app-icon";
import SocialPlatformIcon from "@/components/social-platform-icon";
import RetryPublishingButton from "./retry-publishing-button";
import ContentLibraryActions from "./content-library-actions";
import { getActiveWorkspace, listMyWorkspacesAndBrands } from "@/lib/workspaces/workspace-service";
import { getPublishingRecoveryGuidance } from "@/lib/publishing/recovery-guidance";

const filters = [
  ["All", "all"],
  ["Drafts", "draft"],
  ["Scheduled", "scheduled"],
  ["Published", "published"],
  ["Partial", "partial"],
  ["Failed", "failed"],
] as const;

function platformLabel(platform: string | null) {
  if (!platform) return "Social";
  if (platform === "x") return "X";
  return platform.charAt(0).toUpperCase() + platform.slice(1);
}

function mediaList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string" && /^https?:\/\//i.test(item));
}

function isVideoUrl(url: string) {
  return /\.(?:mp4|mov|webm)(?:[?#]|$)/i.test(url);
}

type FailedTarget = {
  id: string;
  content_id: string;
  status: string;
  updated_at: string | null;
  last_error: string | null;
  social_accounts:
    | { id: string; platform: string; account_name: string | null; username: string | null; status: string; last_error: string | null; token_expires_at: string | null; refresh_token_encrypted: string | null; refresh_token_expires_at: string | null }
    | { id: string; platform: string; account_name: string | null; username: string | null; status: string; last_error: string | null; token_expires_at: string | null; refresh_token_encrypted: string | null; refresh_token_expires_at: string | null }[]
    | null;
};

function statusTone(status: string) {
  if (status === "published") return "border-emerald-300/15 bg-emerald-300/[0.07] text-emerald-200";
  if (status === "failed") return "border-red-300/15 bg-red-300/[0.07] text-red-200";
  if (status === "partial" || status === "needs_review") return "border-amber-300/15 bg-amber-300/[0.07] text-amber-200";
  if (status === "scheduled") return "border-cyan-300/15 bg-cyan-300/[0.07] text-cyan-200";
  return "border-white/[0.08] bg-white/[0.04] text-white/50";
}

type LibraryContentBrand = { id?: string | null; name?: string | null };
type LibraryContentItem = {
  id: string;
  title: string;
  caption: string | null;
  platform: string | null;
  format: string | null;
  status: string;
  scheduled_at: string | null;
  updated_at: string;
  created_at: string;
  media_urls: unknown;
  evergreen_enabled?: boolean | null;
  evergreen_repeat_days?: number | null;
  evergreen_remaining_cycles?: number | null;
  brands?: LibraryContentBrand | LibraryContentBrand[] | null;
};

function resolveItemBrand(brands: LibraryContentItem["brands"]): LibraryContentBrand | null {
  return Array.isArray(brands) ? (brands[0] ?? null) : (brands ?? null);
}

function CompactMediaThumb({ item }: { item: LibraryContentItem }) {
  const media = mediaList(item.media_urls);
  if (!media.length) return (
    <div className="flex h-28 items-center justify-center rounded-xl border border-white/[0.08] bg-white/[0.025] text-xs text-white/30">
      Text-only post
    </div>
  );
  return (
    <div className="relative grid h-28 grid-flow-col auto-cols-fr gap-1 overflow-hidden rounded-xl border border-white/[0.08] bg-black/20">
      {media.slice(0, 3).map((url, index) => (
        <div key={url + index} className="relative flex min-w-0 items-center justify-center overflow-hidden bg-white/[0.035]">
          {isVideoUrl(url)
             ? <video src={url} muted playsInline preload="metadata" aria-label={`Video attachment ${index + 1}`} className="h-full w-full object-contain" />
             : <SafeImage src={url} alt={`Attachment ${index + 1}`} loading="lazy" referrerPolicy="no-referrer" className="h-full w-full object-contain" />}
        </div>
      ))}
      {media.length > 3 && <span className="absolute bottom-1.5 right-2 rounded-md bg-black/70 px-1.5 py-0.5 text-[10px] text-white">+{media.length - 3}</span>}
    </div>
  );
}

function SocialPreview({ item }: { item: LibraryContentItem }) {
  const media = mediaList(item.media_urls);
  const platform = item.platform ?? "social";
  const caption = item.caption ?? "";
  const brand = resolveItemBrand(item.brands)?.name ?? "Brand";
  const scheduled = item.scheduled_at
    ? new Date(item.scheduled_at).toLocaleString()
    : null;

  return (
    <div className="w-full max-w-sm overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm">
      <div className="flex items-center gap-3 border-b border-zinc-100 px-4 py-3">
        <div className="flex h-9 w-9 items-center justify-center rounded-full bg-zinc-900 text-sm font-bold text-white">
          <SocialPlatformIcon platform={platform} size={18} />
        </div>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold">{brand}</p>
          <p className="text-xs text-zinc-500">{platformLabel(platform)} preview</p>
        </div>
        <span className="ml-auto text-zinc-400"><AppIcon name="more-horizontal" size={16} /></span>
      </div>

      {media.length ? (
        <div className={media.length > 1 ? "grid grid-cols-2 gap-0.5 bg-zinc-100" : ""}>
          {media.slice(0, 4).map((url, index) => (
            <div key={url + index} className="relative aspect-square overflow-hidden bg-zinc-100">
              {isVideoUrl(url)
                ? <video src={url} controls playsInline preload="metadata" aria-label="Post video" className="h-full w-full object-contain" />
                : <SafeImage src={url} alt="" referrerPolicy="no-referrer" className="h-full w-full object-contain" />}
              {index === 3 && media.length > 4 && (
                <div className="absolute inset-0 flex items-center justify-center bg-black/45 text-xl font-semibold text-white">
                  +{media.length - 4}
                </div>
              )}
            </div>
          ))}
        </div>
      ) : (
        <div className="flex aspect-[4/3] items-center justify-center bg-gradient-to-br from-zinc-100 via-white to-zinc-200 px-8 text-center">
          <div>
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-white text-zinc-700 shadow-sm">
              <SocialPlatformIcon platform={platform} size={22} />
            </div>
            <p className="text-sm font-medium text-zinc-500">No media attached</p>
            
          </div>
        </div>
      )}

      <div className="px-4 py-3">
        <div className="flex items-center gap-4 text-zinc-700">
          <AppIcon name="heart" size={16} /><AppIcon name="message-circle" size={16} /><AppIcon name="send" size={16} />
          <span className="ml-auto"><AppIcon name="bookmark" size={16} /></span>
        </div>
        <p className="mt-3 line-clamp-4 whitespace-pre-wrap text-sm leading-5 text-zinc-700">
          {caption || "No caption yet."}
        </p>
        {scheduled && (
          <p className="mt-3 text-xs font-medium text-blue-600">Scheduled · {scheduled}</p>
        )}
      </div>
    </div>
  );
}

export default async function ContentLibraryPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; q?: string; page?: string; brand?: string; platform?: string }>;
}) {
  const params = await searchParams;
  const status = params.status && params.status !== "all" ? params.status : null;
  const query = params.q?.trim() ?? "";
  const brandFilter = params.brand ?? "";
  const platformFilter = params.platform ?? "";
  const requestedPage = Number(params.page);
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? Math.min(requestedPage, 10000) : 1;
  const pageSize = 36;
  const offset = (page - 1) * pageSize;
  function hrefFor(pageNumber: number, statusFilter: string | null = status) {
    const next = new URLSearchParams();
    if (statusFilter && statusFilter !== "all") next.set("status", statusFilter);
    if (query) next.set("q", query);
    if (brandFilter) next.set("brand", brandFilter);
    if (platformFilter) next.set("platform", platformFilter);
    if (pageNumber > 1) next.set("page", String(pageNumber));
    return "/dashboard/content" + (next.size ? "?" + next.toString() : "");
  }

  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();

  if (!claims?.claims?.sub) {
    return <main className="p-8">Authentication required.</main>;
  }

  const workspaces = await listMyWorkspacesAndBrands();
  const activeWorkspace = await getActiveWorkspace(workspaces);
  const workspaceBrands = activeWorkspace?.brands ?? [];
  const activeBrandIds = workspaceBrands.map((brand) => brand.id);
  const allowedBrandFilter = activeBrandIds.includes(brandFilter) ? brandFilter : "";
  const allowedPlatforms = ["facebook", "instagram", "linkedin", "threads", "bluesky", "x", "tiktok", "youtube", "pinterest"];
  const allowedPlatformFilter = allowedPlatforms.includes(platformFilter) ? platformFilter : "";

  if (!activeWorkspace || !activeBrandIds.length) {
    return (
      <main className="px-4 py-6 text-zinc-900 sm:px-6 lg:px-8 lg:py-8">
        <div className="mx-auto max-w-3xl rounded-2xl border bg-white p-8 text-center shadow-sm">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-zinc-100 text-xl">
            ✦
          </div>
          <h1 className="mt-4 text-xl font-bold">No brand in this workspace</h1>
          <p className="mt-2 text-sm text-zinc-500">
            Create or select a brand in the active workspace before managing content.
          </p>
          <Link
            href="/dashboard/brands"
            className="mt-5 inline-flex rounded-xl bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-white"
          >
            Manage brands
          </Link>
        </div>
      </main>
    );
  }

  let contentQuery = supabase
    .from("content_items")
    .select(
      "id,title,caption,platform,format,status,scheduled_at,updated_at,created_at,media_urls,evergreen_enabled,evergreen_repeat_days,evergreen_remaining_cycles,brands(id,name)",
      { count: "exact" },
    )
    .order("updated_at", { ascending: false })
    .order("id", { ascending: false })
    .range(offset, offset + pageSize - 1);

  if (activeBrandIds.length) contentQuery = contentQuery.in("brand_id", activeBrandIds);
  if (allowedBrandFilter) contentQuery = contentQuery.eq("brand_id", allowedBrandFilter);
  // A content item can target several providers while its own platform field
  // is "multi-platform". Filter through real publishing destinations instead.
  let platformFilterError: string | null = null;
  if (allowedPlatformFilter) {
    const scopedBrandIds = allowedBrandFilter ? [allowedBrandFilter] : activeBrandIds;
    const { data: matchingTargets, error: targetFilterError } = await supabase
      .from("content_targets")
      .select("content_id,social_accounts!inner(brand_id,platform)")
      .eq("social_accounts.platform", allowedPlatformFilter)
      .in("social_accounts.brand_id", scopedBrandIds);
    if (targetFilterError) {
      platformFilterError = "Could not filter by network. Please retry.";
    } else {
      const contentIds = Array.from(new Set((matchingTargets ?? []).map((target) => target.content_id)));
      // Keep the active brand filter in effect even when a post targets other brands.
      contentQuery = contentQuery.in("id", contentIds.length ? contentIds : ["00000000-0000-0000-0000-000000000000"]);
    }
  }

  // Needs attention is a target-level state: one channel can fail while another succeeds.
  let failedTargetsForDisplay: FailedTarget[] = [];
  if (status === "failed" || status === "partial") {
    const { data: failedTargets } = await supabase
      .from("content_targets")
      .select("id,content_id,status,updated_at,last_error,social_accounts!inner(id,brand_id,platform,account_name,username,status,last_error,token_expires_at,refresh_token_encrypted,refresh_token_expires_at)")
      .in("social_accounts.brand_id", allowedBrandFilter ? [allowedBrandFilter] : activeBrandIds)
      .eq("status", "failed");
    failedTargetsForDisplay = (failedTargets ?? []) as FailedTarget[];
    const failedContentIds = Array.from(new Set(failedTargetsForDisplay.map((target) => target.content_id)));
    if (status === "failed") {
      contentQuery = contentQuery.in(
        "id",
        failedContentIds.length ? failedContentIds : ["00000000-0000-0000-0000-000000000000"],
      );
    } else {
      contentQuery = contentQuery.eq("status", "partial");
    }
  } else if (status) {
    contentQuery = contentQuery.eq("status", status);
  }

  if (query) contentQuery = contentQuery.or(`title.ilike.%${query}%,caption.ilike.%${query}%`);

  const { data: items, error: contentError, count } = platformFilterError
    ? { data: null, error: null, count: 0 }
    : await contentQuery;
  const error = platformFilterError || contentError;
  const totalPages = Math.max(1, Math.ceil((count ?? 0) / pageSize));

  return (
    <main className="bm-library-page bm-library-compact ar-creative-library min-h-[calc(100vh-4.25rem)] bg-[radial-gradient(circle_at_80%_0%,rgba(124,58,237,.08),transparent_30rem)] px-4 py-6 text-white sm:px-6 lg:px-8 lg:py-8">
      <div className="mx-auto max-w-[1700px]">
        <header className="flex flex-col gap-5 border-b border-white/[0.07] pb-6 lg:flex-row lg:items-end lg:justify-between">
          <div>
            
            <h1 className="text-2xl font-semibold tracking-tight">Content library</h1>
            <p className="bm-library-help">Find, edit and reuse your content.</p>
            
          </div>
          <div className="flex flex-wrap gap-2">
            <details className="ar-library-checks"><summary>Publishing checks</summary><div><Link href="/dashboard/publishing/recovery" className="inline-flex items-center rounded-xl border border-amber-200/20 px-4 py-2.5 text-xs font-semibold text-amber-100/85">Publishing issues</Link>
            <Link href="/dashboard/publishing/visibility" className="inline-flex items-center rounded-xl border border-cyan-200/20 px-4 py-2.5 text-xs font-semibold text-cyan-100/85">Verify posts</Link>
            <Link href="/dashboard/publishing/certification" className="inline-flex items-center rounded-xl border border-violet-200/20 px-4 py-2.5 text-xs font-semibold text-violet-100/85">Media checks</Link>
            </div></details>
            <Link href="/ideation-studio" className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.09] bg-white/[0.04] px-3.5 py-2 text-xs font-semibold text-white/80 hover:bg-white/[0.08]"><AppIcon name="compass" size={15} /> Plan Studio</Link>
            <Link href={allowedBrandFilter ? `/dashboard/design-studio?brandId=${encodeURIComponent(allowedBrandFilter)}` : "/dashboard/design-studio"} className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.09] bg-white/[0.04] px-3.5 py-2 text-xs font-semibold text-white/80 hover:bg-white/[0.08]"><AppIcon name="palette" size={15} /> Design visual</Link>
            <Link href="/dashboard/calendar" className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.09] bg-white/[0.04] px-3.5 py-2 text-xs font-semibold text-white/80 hover:bg-white/[0.08]"><AppIcon name="calendar" size={15} /> Calendar</Link>
            <Link href="/dashboard/tools" className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.09] bg-white/[0.04] px-3.5 py-2 text-xs font-semibold text-white/80 hover:bg-white/[0.08]"><AppIcon name="folder" size={15} /> Media</Link>
            <Link href="/dashboard/content-studio" className="ar-flow-primary inline-flex items-center gap-1.5"><AppIcon name="plus" size={16} /> New post</Link>
          </div>
        </header>

        <div className="bm-library-toolbar mt-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex gap-2 overflow-x-auto pb-1">
            {filters.map(([label, value]) => (
              <Link key={value} href={hrefFor(1, value)} aria-current={(status ?? "all") === value ? "page" : undefined} className={`shrink-0 rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${(status ?? "all") === value ? "border-white/[0.12] bg-white/[0.09] text-white" : "border-white/[0.07] bg-white/[0.025] text-white/35 hover:text-white/65"}`}>{label}</Link>
            ))}
          </div>
          <form className="bm-library-search flex w-full gap-2 lg:max-w-sm" method="get">
            {status && <input type="hidden" name="status" value={status} />}
            {allowedBrandFilter && <input type="hidden" name="brand" value={allowedBrandFilter} />}
            {allowedPlatformFilter && <input type="hidden" name="platform" value={allowedPlatformFilter} />}
            <input name="q" defaultValue={query} aria-label="Search posts" placeholder="Search posts…" className="min-w-0 flex-1 rounded-xl border border-white/[0.08] bg-white/[0.025] px-4 py-2.5 text-xs text-white outline-none placeholder:text-white/20 focus:border-violet-300/35" />
            <button className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.08] bg-white/[0.05] px-4 py-2.5 text-xs font-semibold text-white/65"><AppIcon name="search" size={14} /> Search</button>
          </form>
        </div>

        <form className="bm-library-scope mt-3" method="get" aria-label="Filter posts by brand and network">
          {status && <input type="hidden" name="status" value={status} />}
          {query && <input type="hidden" name="q" value={query} />}
          <label>Brand
            <select name="brand" defaultValue={allowedBrandFilter} aria-label="Filter posts by brand">
              <option value="">All brands</option>
              {workspaceBrands.map((brand) => <option key={brand.id} value={brand.id}>{brand.name}</option>)}
            </select>
          </label>
          <label>Network
            <select name="platform" defaultValue={allowedPlatformFilter} aria-label="Filter posts by network">
              <option value="">All networks</option>
              {allowedPlatforms.map((platform) => <option key={platform} value={platform}>{platform === "x" ? "X" : platformLabel(platform)}</option>)}
            </select>
          </label>
          <button type="submit" className="inline-flex items-center gap-1.5"><AppIcon name="filter" size={14} /> Apply</button>
          {(allowedBrandFilter || allowedPlatformFilter || query || status) && <Link href="/dashboard/content" className="bm-library-clear inline-flex items-center gap-1"><AppIcon name="x" size={13} /> Clear</Link>}
        </form>
        {!error && (count ?? 0) > 0 ? (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-white/50">
            <span>Showing {offset + 1}–{Math.min(offset + pageSize, count ?? 0)} of {count} posts · Page {page} of {totalPages}</span>
            <div className="flex items-center gap-2">
              {page > 1 && <Link href={hrefFor(page - 1)} className="rounded-lg border border-white/15 px-3 py-1.5 hover:bg-white/10">Previous</Link>}
              {page < totalPages && <Link href={hrefFor(page + 1)} className="rounded-lg border border-white/15 px-3 py-1.5 hover:bg-white/10">Next</Link>}
            </div>
          </div>
        ) : null}
        {error ? (
          <div role="alert" className="mt-6 rounded-2xl border border-red-300/15 bg-red-300/[0.05] p-5 text-sm text-red-200">{platformFilterError || "Could not load your content."}</div>
        ) : !items?.length ? (
          <div className="mt-6 rounded-[26px] border border-dashed border-white/[0.10] bg-white/[0.02] p-12 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-white/[0.05] text-white/40"><AppIcon name="sparkles" size={24} /></div>
            <h2 className="mt-4 font-semibold">No content found</h2>
            <p className="mt-1 text-sm text-white/30">{query || status ? "Try another filter or search." : "Create your first post from Create."}</p>
            {!query && !status && <Link href="/dashboard/content-studio" className="mt-5 inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-zinc-950"><AppIcon name="plus" size={16} /> Create content</Link>}
          </div>
        ) : (
          <div className="ar-post-groups mt-4">
            {groupPostsByDay(items as LibraryContentItem[],(item)=>item.updated_at).map(group=><section className="ar-post-day" key={group.key}><h3>{group.label}</h3><div className="ar-post-grid ar-library-grid">
            {group.items.map((item) => {
              const media = mediaList(item.media_urls);
              const itemBrand = resolveItemBrand(item.brands);
              return (
                <article key={item.id} className="bm-library-post-card flex min-w-0 flex-col rounded-2xl border border-white/[0.08] bg-white/[0.025] p-3 transition hover:border-violet-200/70">
                  <div className="bm-library-row-layout min-w-0">
                    <PostCardMedia media={item.media_urls}/>
                    <div className="bm-library-row-content min-w-0">
                      <div className="flex flex-wrap items-center gap-2 bm-library-card-tags">
                        <span className="rounded-lg bg-white/[0.05] px-2.5 py-1 text-[10px] font-semibold text-white/45">{itemBrand?.name ?? "Brand"}</span>
                        <span className="rounded-lg bg-white/[0.05] px-2.5 py-1 text-[10px] font-semibold text-white/45">{platformLabel(item.platform)}</span>
                        <span data-post-status={item.status} className={`bm-library-status rounded-lg border px-2.5 py-1 text-[10px] font-semibold capitalize ${statusTone(item.status)}`}>{item.status === "published" ? "Published" : item.status}</span>
                        {item.evergreen_enabled && <span className="rounded-lg border border-violet-300/20 bg-violet-400/10 px-2.5 py-1 text-[10px] font-semibold text-violet-200">Evergreen{(item.evergreen_remaining_cycles ?? 0) > 0 ? ` · ${item.evergreen_remaining_cycles}× / ${item.evergreen_repeat_days ?? 21}d` : ""}</span>}
                      </div>
                      <h2 className="mt-2 line-clamp-2 text-sm font-semibold text-white/90">{item.title}</h2>
                      <p className="mt-2 line-clamp-2 whitespace-pre-wrap break-words text-xs leading-5 text-white/45">{item.caption || "No caption yet."}</p>
                      {(status === "failed" || status === "partial") && failedTargetsForDisplay.filter((target) => target.content_id === item.id).map((target) => {
                        const account = Array.isArray(target.social_accounts) ? target.social_accounts[0] : target.social_accounts;
                        const recovery = getPublishingRecoveryGuidance({
                          targetStatus: target.status,
                          targetUpdatedAt: target.updated_at,
                          accountStatus: account?.status ?? null,
                          tokenExpiresAt: account?.token_expires_at ?? null,
                          hasRefreshToken: Boolean(account?.refresh_token_encrypted),
                          refreshTokenExpiresAt: account?.refresh_token_expires_at ?? null,
                        });
                        const brandId = Array.isArray(item.brands) ? item.brands[0]?.id : item.brands?.id;
                        return (
                          <details key={target.id} className="mt-2 rounded-xl border border-red-300/15 bg-red-300/[0.045] p-2.5">
                            <summary className="cursor-pointer text-xs font-semibold text-red-100">{platformLabel(account?.platform ?? null)} · Needs attention</summary>
                            <div className="mt-2">
                            <p className="text-xs text-red-100">{account?.account_name || account?.username || "Social account"}</p>
                            
                            
                            {recovery.action === "retry_publish" ? (
                              <RetryPublishingButton targetId={target.id} />
                            ) : recovery.action === "reconnect_account" && brandId ? (
                              <Link href={`/dashboard/brands/${brandId}/social-accounts`} className="mt-3 inline-flex rounded-xl bg-white px-3.5 py-2 text-xs font-bold text-zinc-950">
                                Reconnect account
                              </Link>
                            ) : (
                              <Link href="/dashboard/social-accounts" className="mt-3 inline-flex rounded-xl border border-white/[0.10] px-3.5 py-2 text-xs font-semibold text-white/65">
                                Manage accounts
                              </Link>
                            )}
                            </div>
                          </details>
                        );
                      })}
                      <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-white/35">
                        <span>{media.length} attachment{media.length === 1 ? "" : "s"}</span>
                        <span>{new Date(item.updated_at).toLocaleDateString("en-UG",{timeZone:"Africa/Kampala",day:"numeric",month:"short"})}</span>
                        {item.scheduled_at && <span>Scheduled {new Date(item.scheduled_at).toLocaleString()}</span>}
                      </div>
                      <div className="bm-library-row-actions ar-post-actions mt-3 flex flex-wrap gap-2">
                        <Link href={`/dashboard/content-studio?contentId=${item.id}`} className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.09] bg-white/[0.025] px-3.5 py-2.5 text-xs font-semibold text-white/65 hover:bg-white/[0.06]"><AppIcon name="pencil" size={13} /> Edit</Link>
                        {item.status === "draft" && <Link href={`/dashboard/content-studio?contentId=${item.id}&action=publish`} className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2.5 text-xs font-bold text-zinc-950"><AppIcon name="send" size={13} /> Publish</Link>}
                        <Link href={`/dashboard/content-studio?duplicateFrom=${encodeURIComponent(item.id)}`} className="bm-library-reuse inline-flex items-center gap-1.5 rounded-xl border border-white/[0.09] bg-white/[0.025] px-3.5 py-2.5 text-xs font-semibold text-white/65 hover:bg-white/[0.06]" title="Make a new draft for this brand without reusing scheduled times or channels"><AppIcon name="copy" size={13} /> Reuse</Link>
                        <ContentLibraryActions contentId={item.id} evergreenEnabled={Boolean(item.evergreen_enabled)} status={item.status} />
                      </div>
                    </div>
                    <details className="bm-library-row-preview group rounded-lg border border-white/[0.06] bg-white/[0.02] p-2">
                      <summary className="cursor-pointer text-[11px] font-semibold text-white/60">Preview</summary>
                      <div className="mt-2 flex justify-center"><SocialPreview item={item} /></div>
                    </details>
                  </div>
                </article>
              );
            })}</div></section>)}
          </div>
        )}
        {!error && (count ?? 0) > pageSize ? (
          <nav aria-label="Library pages" className="mt-5 flex items-center justify-center gap-3 text-xs text-white/70">
            {page > 1 && <Link href={hrefFor(page - 1)} className="rounded-lg border border-white/15 px-4 py-2 hover:bg-white/10">Previous</Link>}
            <span>Page {page} of {totalPages}</span>
            {page < totalPages && <Link href={hrefFor(page + 1)} className="rounded-lg border border-white/15 px-4 py-2 hover:bg-white/10">Next</Link>}
          </nav>
        ) : null}
      </div>
    </main>
  )
}
