import { createClient } from "@/lib/supabase/server";
import Link from "next/link";
import { getActiveWorkspace, listMyWorkspacesAndBrands } from "@/lib/workspaces/workspace-service";
import CalendarView, { type CalendarItem } from "./calendar-view";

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

export default async function CalendarPage() {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub) {
    return <main className="p-8">Authentication required.</main>;
  }

  const workspaces = await listMyWorkspacesAndBrands();
  const activeWorkspace = await getActiveWorkspace(workspaces);
  const brandIds = (activeWorkspace?.brands ?? []).map((brand) => brand.id);

  const { data: targets, error } = await supabase
    .from("content_targets")
    .select(
      "id,content_id,scheduled_at,status,published_at,provider_post_id,last_error,social_accounts(platform,account_name,username),content_items(id,title,caption,status,media_urls,brands(name))",
    )
    .not("scheduled_at", "is", null)
    .order("scheduled_at", { ascending: true });

  const activeTargets = (targets ?? []).filter((target: any) => {\n    const content = one(target.content_items as CalendarTarget["content_items"]);\n    const brand = content ? one(content.brands) : null;\n    return !!brand && brandIds.some((id) => (activeWorkspace?.brands ?? []).some((b) => b.id === id && b.name === brand.name));\n  });\n\n  const items: CalendarItem[] = activeTargets.map((target) => {
    const account = one(target.social_accounts as CalendarTarget["social_accounts"]);
    const content = one(target.content_items as CalendarTarget["content_items"]);
    const brand = content ? one(content.brands) : null;
    return {
      id: target.id,
      content_id: target.content_id,
      scheduled_at: target.scheduled_at,
      status: target.status,
      published_at: target.published_at,
      provider_post_id: target.provider_post_id,
      last_error: target.last_error,
      account,
      content: content
        ? {
            id: content.id,
            title: content.title,
            caption: content.caption,
            status: content.status,
            media_urls: content.media_urls,
          }
        : null,
      brand,
    };
  });

  return (
    <main className="px-4 py-6 text-zinc-900 sm:px-6 lg:px-8 lg:py-8">
      <div className="mx-auto max-w-7xl">
        <div className="flex flex-col justify-between gap-4 border-b border-zinc-200 pb-6 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-zinc-400">Publish</p>
            <h1 className="mt-2 text-3xl font-bold">Calendar</h1>
            <p className="mt-1 text-zinc-600">Plan, review, and open scheduled content by publishing destination.</p>
          </div>
          <Link href="/dashboard/content-studio" className="rounded-lg bg-zinc-900 px-4 py-2 text-sm font-semibold text-white">
            Create content
          </Link>
        </div>

        {error ? (
          <div className="mt-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            Unable to load the publishing calendar: {error.message}
          </div>
        ) : (
          <CalendarView items={items} />
        )}
      </div>
    </main>
  );
}
