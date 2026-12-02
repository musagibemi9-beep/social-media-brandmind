import { createClient } from "@/lib/supabase/server";
import Link from "next/link";
import { getActiveWorkspace, listMyWorkspacesAndBrands } from "@/lib/workspaces/workspace-service";
import CalendarView, { type CalendarItem } from "./calendar-view";

type CalendarBrand = { id: string; name: string; website_url?: string | null };
type CalendarAccount = { metadata?:unknown; id: string; brand_id: string; platform: string; account_name: string | null; username: string | null; status: string; provider_account_id: string };
type CalendarContent = {
  id: string;
  title: string;
  caption: string;
  status: string;
  media_urls: unknown;
  evergreen_enabled?: boolean | null;
  evergreen_repeat_days?: number | null;
  evergreen_remaining_cycles?: number | null;
  brands: CalendarBrand | CalendarBrand[] | null;
};
type CalendarTarget = {
  id: string;
  content_id: string;
  scheduled_at: string | null;
  status: string;
  published_at: string | null;
  provider_post_id: string | null;
  last_error: string | null;
  social_accounts:
    | { id: string; platform: string; account_name: string | null; username: string | null }
    | { id: string; platform: string; account_name: string | null; username: string | null }[]
    | null;
  content_items: CalendarContent | CalendarContent[] | null;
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
  const brandIds = (activeWorkspace?.brands ?? []).filter(brand=>brand.status!=="archived").map((brand) => brand.id);

  const { data: socialAccounts,error:accountError } = brandIds.length
    ? await supabase.from("social_accounts").select("id,brand_id,platform,account_name,username,status,provider_account_id,token_expires_at,refresh_token_encrypted,refresh_token_expires_at,metadata").in("brand_id", brandIds).order("created_at", { ascending: false })
    : { data: [] as CalendarAccount[],error:null };

  const { data: targets, error,count:targetCount } = brandIds.length ? await supabase
    .from("content_targets")
    .select(
      "id,content_id,scheduled_at,status,published_at,provider_post_id,last_error,social_accounts(id,platform,account_name,username),content_items!inner(id,brand_id,title,caption,status,media_urls,evergreen_enabled,evergreen_repeat_days,evergreen_remaining_cycles,brands(id,name))", {count:"exact"}
    )
    .in("content_items.brand_id",brandIds)
    .not("scheduled_at", "is", null)
    .order("scheduled_at", { ascending: false }).order("id",{ascending:false}).limit(1000) : {data:[],error:null,count:0};

  const draftResult=brandIds.length?await supabase.from("content_items").select("id,title,brand_id",{count:"exact"}).in("brand_id",brandIds).eq("status","draft").order("updated_at",{ascending:false}).limit(6):{data:[],error:null,count:0};
  const activeTargets = (targets ?? []).filter((target) => {
    const typedTarget = target as CalendarTarget;
    const content = one(typedTarget.content_items);
    const brand = content ? one(content.brands) : null;
    const account = one(typedTarget.social_accounts);
    return !!brand && !!account && brandIds.includes(brand.id) && (socialAccounts ?? []).some((linked) => linked.id === account.id && linked.brand_id === brand.id);
  });

  const items: CalendarItem[] = activeTargets.map((rawTarget) => {
    const target = rawTarget as CalendarTarget;
    const account = one(target.social_accounts);
    const content = one(target.content_items);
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
            evergreen_enabled: Boolean(content.evergreen_enabled),
            evergreen_repeat_days: content.evergreen_repeat_days ?? null,
            evergreen_remaining_cycles: content.evergreen_remaining_cycles ?? null,
          }
        : null,
      brand,
    };
  });

  return (
    <main className="bm-calendar-page bm-calendar-compact min-h-[calc(100vh-4.25rem)] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      <div className="mx-auto max-w-[1700px]">
        <div className="bm-calendar-heading flex flex-col gap-5 border-b pb-6 lg:flex-row lg:items-end lg:justify-between">
          <div>
            
            <h1 className="text-2xl font-semibold tracking-tight">Calendar</h1>
            <p className="bm-calendar-description">Publishing schedule · local time · loaded destination records</p>
            
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href="/dashboard/publishing/visibility" className="rounded-xl border border-cyan-200/30 px-3 py-2.5 text-xs font-semibold text-cyan-700">Check posts</Link>
            <Link href="/dashboard/content-studio" className="bm-calendar-create rounded-xl px-4 py-2.5 text-sm font-bold text-white transition">+ New post</Link>
          </div>
        </div>
        {targetCount!==null&&targetCount>1000&&<p className="text-xs" role="status">Showing the latest 1,000 scheduled destination records of {targetCount}. Older records may be absent. <Link href="/dashboard/content">Browse library</Link></p>}
        <details className="ar-settings-content my-2"><summary>Unscheduled drafts ({draftResult.error?"Unavailable":draftResult.count??"—"})</summary>{draftResult.error?<p>Could not load drafts.</p>:draftResult.data?.length?<div className="ar-settings-rows">{draftResult.data.map(d=><Link key={d.id} href={"/dashboard/content-studio?contentId="+encodeURIComponent(d.id)}><span><strong>{d.title||"Untitled draft"}</strong><small>{activeWorkspace?.brands.find(b=>b.id===d.brand_id)?.name??"Brand"}</small></span><span>Open</span></Link>)}</div>:<p>No drafts.</p>}<Link href="/dashboard/content?status=draft">All drafts</Link></details>
        <details className="ar-flow-secondary ar-calendar-overview"><summary>Publishing overview</summary>        <div aria-label="Publishing overview for loaded destinations" className="bm-calendar-stats bm-calendar-summary mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="bm-calendar-stat"><span>Scheduled</span><strong>{new Set(items.filter((item) => item.status === "queued").map((item) => item.content_id)).size}</strong></div>
          <div className="bm-calendar-stat"><span>Published</span><strong>{new Set(items.filter((item) => item.status === "published").map((item) => item.content_id)).size}</strong></div>
          <div className="bm-calendar-stat"><span>Failed</span><strong>{new Set(items.filter((item) => item.status === "failed").map((item) => item.content_id)).size}</strong></div>
          <div className="bm-calendar-stat"><span>Scheduled days</span><strong>{new Set(items.filter((item) => item.scheduled_at && item.status === "queued").map((item) => new Date(item.scheduled_at!).toLocaleDateString("en-CA"))).size}</strong></div>
        </div>
        </details>
        {error||accountError ? (
          <div className="mt-6 rounded-2xl border border-red-300/15 bg-red-300/[0.05] p-5 text-sm text-red-700" role="alert">Unable to load the publishing calendar.</div>
        ) : (
          <CalendarView items={items.sort((a,b)=>(a.scheduled_at??"").localeCompare(b.scheduled_at??""))} brands={(activeWorkspace?.brands ?? []).filter(brand=>brand.status!=="archived").map((brand) => ({ id: brand.id, name: brand.name, websiteUrl: brand.website_url }))} accounts={(socialAccounts ?? []) as CalendarAccount[]} drafts={(draftResult.data ?? []).map((d) => ({ id: d.id, title: d.title, brandId: d.brand_id }))} />
        )}
      </div>
    </main>
  );
}
