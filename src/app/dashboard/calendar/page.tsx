import { createClient } from "@/lib/supabase/server";
import Link from "next/link";

type CalendarTarget = {
  id: string;
  content_id: string;
  scheduled_at: string | null;
  status: string;
  published_at: string | null;
  provider_post_id: string | null;
  last_error: string | null;
  social_accounts:
    | { platform: string; account_name: string | null; username: string | null }
    | { platform: string; account_name: string | null; username: string | null }[]
    | null;
  content_items:
    | {
        id: string;
        title: string;
        caption: string;
        status: string;
        media_urls: unknown;
        brands: { name: string } | { name: string }[] | null;
      }
    | {
        id: string;
        title: string;
        caption: string;
        status: string;
        media_urls: unknown;
        brands: { name: string } | { name: string }[] | null;
      }[]
    | null;
};

function one<T>(value: T | T[] | null): T | null {
  return Array.isArray(value) ? value[0] ?? null : value;
}

function formatDate(value: string | null) {
  if (!value) return "Unscheduled";
  return new Intl.DateTimeFormat("en-UG", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function statusClass(status: string) {
  if (status === "published") return "bg-emerald-50 text-emerald-700";
  if (status === "failed") return "bg-red-50 text-red-700";
  if (status === "publishing") return "bg-amber-50 text-amber-700";
  if (status === "queued") return "bg-blue-50 text-blue-700";
  return "bg-zinc-100 text-zinc-700";
}

export default async function CalendarPage() {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub) {
    return <main className="p-8">Authentication required.</main>;
  }

  const { data: targets, error } = await supabase
    .from("content_targets")
    .select(
      "id,content_id,scheduled_at,status,published_at,provider_post_id,last_error,social_accounts(platform,account_name,username),content_items(id,title,caption,status,media_urls,brands(name))",
    )
    .not("scheduled_at", "is", null)
    .order("scheduled_at", { ascending: true });

  const items = (targets ?? []).map((target) => {
    const account = one(target.social_accounts as CalendarTarget["social_accounts"]);
    const content = one(target.content_items as CalendarTarget["content_items"]);
    const brand = content ? one(content.brands) : null;
    return { ...target, account, content, brand };
  });

  return (
    <main className="min-h-screen bg-zinc-50 px-4 py-6 text-zinc-900 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl">
        <div className="flex flex-col justify-between gap-4 border-b pb-6 sm:flex-row sm:items-end">
          <div>
            <Link href="/dashboard" className="text-sm text-zinc-500">← Overview</Link>
            <h1 className="mt-2 text-3xl font-bold">Calendar</h1>
            <p className="mt-1 text-zinc-600">Scheduled content by destination and publishing status.</p>
          </div>
          <Link href="/dashboard/content-studio" className="rounded-lg bg-zinc-900 px-4 py-2 text-sm font-semibold text-white">
            Create content
          </Link>
        </div>

        <div className="mt-6 rounded-2xl border bg-white p-5 shadow-sm">
          {error ? (
            <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
              Unable to load the publishing calendar: {error.message}
            </div>
          ) : !items.length ? (
            <div className="p-10 text-center text-zinc-500">
              Nothing scheduled yet. Create content and schedule it to connected destinations.
            </div>
          ) : (
            <div className="grid gap-3">
              {items.map((item) => {
                const media = Array.isArray(item.content?.media_urls) ? item.content.media_urls : [];
                return (
                  <article key={item.id} className="rounded-xl border p-4">
                    <div className="flex flex-col justify-between gap-4 md:flex-row md:items-start">
                      <div className="min-w-0">
                        <div className="flex flex-wrap gap-2 text-xs">
                          <span className="rounded-full bg-zinc-100 px-2.5 py-1">{item.brand?.name ?? "Brand"}</span>
                          <span className="rounded-full bg-zinc-100 px-2.5 py-1 capitalize">{item.account?.platform ?? "Destination"}</span>
                          <span className={`rounded-full px-2.5 py-1 capitalize ${statusClass(item.status)}`}>{item.status}</span>
                        </div>
                        <h2 className="mt-2 font-semibold">{item.content?.title ?? "Untitled content"}</h2>
                        <p className="mt-1 text-sm text-zinc-500">{item.account?.account_name || item.account?.username || "Connected account"}</p>
                      </div>
                      <time className="shrink-0 text-sm font-semibold">{formatDate(item.scheduled_at)}</time>
                    </div>
                    {item.content?.caption && (
                      <p className="mt-3 line-clamp-2 text-sm leading-6 text-zinc-600">{item.content.caption}</p>
                    )}
                    <div className="mt-3 flex flex-wrap gap-3 text-xs text-zinc-500">
                      {media.length > 0 && <span>{media.length} media {media.length === 1 ? "item" : "items"}</span>}
                      {item.published_at && <span>Published {formatDate(item.published_at)}</span>}
                      {item.last_error && <span className="text-red-600">{item.last_error}</span>}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
