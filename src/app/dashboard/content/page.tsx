import { createClient } from "@/lib/supabase/server";
import Link from "next/link";
import { getActiveWorkspace, listMyWorkspacesAndBrands } from "@/lib/workspaces/workspace-service";

const filters = [
  ["All", "all"],
  ["Drafts", "draft"],
  ["Scheduled", "scheduled"],
  ["Published", "published"],
  ["Failed", "failed"],
] as const;

function platformLabel(platform: string | null) {
  if (!platform) return "Social";
  if (platform === "x") return "X";
  return platform.charAt(0).toUpperCase() + platform.slice(1);
}

function platformIcon(platform: string | null) {
  if (platform === "instagram") return "◎";
  if (platform === "facebook") return "f";
  if (platform === "linkedin") return "in";
  if (platform === "x") return "𝕏";
  if (platform === "tiktok") return "♪";
  if (platform === "pinterest") return "P";
  if (platform === "bluesky") return "✦";
  return "•";
}

function mediaList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string");
}

function SocialPreview({ item }: { item: any }) {
  const media = mediaList(item.media_urls);
  const platform = item.platform ?? "social";
  const caption = item.caption ?? "";
  const brand = item.brands?.name ?? "Brand";
  const scheduled = item.scheduled_at
    ? new Date(item.scheduled_at).toLocaleString()
    : null;

  return (
    <div className="w-full max-w-sm overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm">
      <div className="flex items-center gap-3 border-b border-zinc-100 px-4 py-3">
        <div className="flex h-9 w-9 items-center justify-center rounded-full bg-zinc-900 text-sm font-bold text-white">
          {platformIcon(platform)}
        </div>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold">{brand}</p>
          <p className="text-xs text-zinc-500">{platformLabel(platform)} preview</p>
        </div>
        <span className="ml-auto text-zinc-400">•••</span>
      </div>

      {media.length ? (
        <div className={media.length > 1 ? "grid grid-cols-2 gap-0.5 bg-zinc-100" : ""}>
          {media.slice(0, 4).map((url, index) => (
            <div key={url + index} className="relative aspect-square overflow-hidden bg-zinc-100">
              <img src={url} alt="" className="h-full w-full object-cover" />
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
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-white text-xl shadow-sm">
              {platformIcon(platform)}
            </div>
            <p className="text-sm font-medium text-zinc-500">No media attached</p>
            <p className="mt-1 text-xs text-zinc-400">Text-only post preview</p>
          </div>
        </div>
      )}

      <div className="px-4 py-3">
        <div className="flex gap-4 text-lg text-zinc-700">
          <span>♡</span><span>○</span><span>↗</span>
          <span className="ml-auto">♡</span>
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
  searchParams: Promise<{ status?: string; q?: string }>;
}) {
  const params = await searchParams;
  const status = params.status && params.status !== "all" ? params.status : null;
  const query = params.q?.trim() ?? "";

  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();

  if (!claims?.claims?.sub) {
    return <main className="p-8">Authentication required.</main>;
  }

  const workspaces = await listMyWorkspacesAndBrands();
  const activeWorkspace = await getActiveWorkspace(workspaces);
  const activeBrandIds = (activeWorkspace?.brands ?? []).map((brand) => brand.id);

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
      "id,title,caption,platform,format,status,scheduled_at,updated_at,created_at,media_urls,brands(id,name)"
    )
    .order("updated_at", { ascending: false });

  if (activeBrandIds.length) contentQuery = contentQuery.in("brand_id", activeBrandIds);

  if (status) contentQuery = contentQuery.eq("status", status);
  if (query) contentQuery = contentQuery.or(`title.ilike.%${query}%,caption.ilike.%${query}%`);

  const { data: items, error } = await contentQuery;

  return (
    <main className="px-4 py-6 text-zinc-900 sm:px-6 lg:px-8 lg:py-8">
      <div className="mx-auto max-w-7xl">
        <header className="flex flex-col gap-4 border-b pb-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-zinc-400">Publish</p>
            <h1 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">Content Library</h1>
            <p className="mt-1 text-sm text-zinc-600">Review content before it goes live.</p>
          </div>
          <Link
            href="/dashboard/content-studio"
            className="inline-flex justify-center rounded-xl bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-white"
          >
            + Create content
          </Link>
        </header>

        <div className="mt-5 flex gap-2 overflow-x-auto pb-1">
          {filters.map(([label, value]) => (
            <Link
              key={value}
              href={value === "all" ? "/dashboard/content" : `/dashboard/content?status=${value}`}
              className={`shrink-0 rounded-full border px-4 py-2 text-sm font-semibold ${(status ?? "all") === value ? "border-zinc-900 bg-zinc-900 text-white" : "border-zinc-200 bg-white text-zinc-600"}`}
            >
              {label}
            </Link>
          ))}
        </div>

        <form className="mt-3 flex gap-2" method="get">
          {status && <input type="hidden" name="status" value={status} />}
          <input
            name="q"
            defaultValue={query}
            placeholder="Search your content…"
            className="min-w-0 flex-1 rounded-xl border border-zinc-200 bg-white px-4 py-3 text-sm outline-none focus:border-zinc-500"
          />
          <button className="rounded-xl bg-white px-4 py-3 text-sm font-semibold shadow-sm ring-1 ring-zinc-200">
            Search
          </button>
        </form>

        {error ? (
          <div className="mt-6 rounded-2xl border border-red-200 bg-red-50 p-5 text-sm text-red-700">
            Could not load your content.
          </div>
        ) : !items?.length ? (
          <div className="mt-6 rounded-2xl border bg-white p-10 text-center shadow-sm">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-zinc-100 text-xl">
              ✦
            </div>
            <h2 className="mt-4 font-semibold">No content found</h2>
            <p className="mt-1 text-sm text-zinc-500">
              {query || status ? "Try another filter or search." : "Create your first post from Content Studio."}
            </p>
            {!query && !status && (
              <Link
                href="/dashboard/content-studio"
                className="mt-5 inline-block rounded-xl bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-white"
              >
                Create content
              </Link>
            )}
          </div>
        ) : (
          <div className="mt-6 space-y-5">
            {items.map((item: any) => {
              const media = mediaList(item.media_urls);
              const statusClass =
                item.status === "published"
                  ? "bg-emerald-50 text-emerald-700"
                  : item.status === "failed"
                    ? "bg-red-50 text-red-700"
                    : item.status === "scheduled"
                      ? "bg-blue-50 text-blue-700"
                      : "bg-zinc-100 text-zinc-700";

              return (
                <article key={item.id} className="overflow-hidden rounded-2xl border bg-white shadow-sm">
                  <div className="grid gap-6 p-4 sm:p-5 lg:grid-cols-[minmax(0,1fr)_minmax(280px,360px)]">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full bg-zinc-100 px-2.5 py-1 text-xs font-medium">
                          {item.brands?.name ?? "Brand"}
                        </span>
                        <span className="rounded-full bg-zinc-100 px-2.5 py-1 text-xs font-medium">
                          {platformLabel(item.platform)}
                        </span>
                        <span className={`rounded-full px-2.5 py-1 text-xs font-semibold capitalize ${statusClass}`}>
                          {item.status}
                        </span>
                      </div>

                      <h2 className="mt-3 text-lg font-semibold">{item.title}</h2>
                      <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-zinc-600">
                        {item.caption || "No caption yet."}
                      </p>

                      <div className="mt-5 flex flex-wrap gap-2 text-xs text-zinc-500">
                        <span>{media.length} media {media.length === 1 ? "item" : "items"}</span>
                        <span>•</span>
                        <span>Updated {new Date(item.updated_at).toLocaleDateString()}</span>
                        {item.scheduled_at && (
                          <>
                            <span>•</span>
                            <span>{new Date(item.scheduled_at).toLocaleString()}</span>
                          </>
                        )}
                      </div>

                      <div className="mt-5 flex flex-wrap gap-2">
                        <Link
                          href={`/dashboard/content-studio?contentId=${item.id}`}
                          className="rounded-xl border px-3.5 py-2.5 text-sm font-semibold"
                        >
                          View / Edit
                        </Link>
                        {item.status === "draft" && (
                          <Link
                            href={`/dashboard/content-studio?contentId=${item.id}&action=publish`}
                            className="rounded-xl bg-zinc-950 px-3.5 py-2.5 text-sm font-bold text-white transition hover:bg-zinc-800"
                          >
                            Publish now
                          </Link>
                        )}
                        <Link
                          href={`/dashboard/content-studio?duplicateFrom=${item.id}`}
                          className="rounded-xl border px-3.5 py-2.5 text-sm font-semibold"
                        >
                          Duplicate
                        </Link>
                      </div>
                    </div>

                    <div className="flex justify-center lg:justify-end">
                      <SocialPreview item={item} />
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </main>
  );
}
