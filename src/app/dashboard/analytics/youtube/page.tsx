import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getActiveWorkspace, listMyWorkspacesAndBrands } from "@/lib/workspaces/workspace-service";
import { getValidSocialAccessToken } from "@/lib/social/social-token-lifecycle";
import { fetchYouTubeChannelReport, YOUTUBE_ANALYTICS_SCOPE, type YouTubeReportResult } from "@/lib/analytics/youtube-channel-report";

export const dynamic = "force-dynamic";

type Account = {
  id: string; brand_id: string; account_name: string | null; provider_account_id: string;
  status: string; scopes: string[] | null; metadata: Record<string,unknown> | null;
};
type ArchiveVideo = {
  provider_post_id: string; permalink: string | null; published_at: string | null;
  caption: string | null; metrics: Record<string,unknown> | null;
};
function metricValue(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value) && value >= 0) return value;
  return null;
}
const formatted = (n: number | null) => n === null ? "—" : new Intl.NumberFormat("en-UG").format(n);

export default async function YouTubeAnalyticsPage({
  searchParams,
}: {searchParams: Promise<{brand?:string; account?:string}>}) {
  const params = await searchParams;
  const supabase = await createClient();
  const {data:auth,error:authError}=await supabase.auth.getClaims();
  if(authError||!auth?.claims?.sub) return <main className="p-7 text-slate-700">Sign in to see YouTube analytics.</main>;

  const workspace=await getActiveWorkspace(await listMyWorkspacesAndBrands());
  const brands=workspace?.brands??[];
  const chosenBrand=brands.find(brand=>brand.id===params.brand)??brands[0]??null;
  if(!chosenBrand) return <main className="p-7"><h1 className="text-xl font-semibold">YouTube analytics</h1><p className="mt-2">Create a brand first.</p></main>;

  // RLS authorizes account access. Do not fetch encrypted tokens until an
  // authenticated member can see the requested account inside this brand.
  const {data:visibleAccounts,error:accountError}=await supabase.from("social_accounts")
    .select("id,brand_id,account_name,provider_account_id,status,scopes,metadata")
    .eq("brand_id",chosenBrand.id).eq("platform","youtube").eq("status","connected")
    .order("created_at",{ascending:false}).limit(50);
  const accounts=((visibleAccounts??[]) as Account[]).filter(account=>account.metadata?.brandmindArchived!==true);
  const selected=accounts.find(account=>account.id===params.account)??accounts[0]??null;

  const {data:archiveRows,error:archiveError}=selected
    ?await supabase.from("social_post_archive")
      .select("provider_post_id,permalink,published_at,caption,metrics")
      .eq("brand_id",chosenBrand.id).eq("social_account_id",selected.id)
      .order("published_at",{ascending:false}).limit(100)
    :{data:[],error:null};
  const videos=(archiveRows??[]) as ArchiveVideo[];
  const countMetric=(name:string)=>videos.reduce((acc,video)=>{
    const number=metricValue(video.metrics?.[name]);
    return {sum:acc.sum+(number??0),available:acc.available+(number===null?0:1)};
  },{sum:0,available:0});
  const views=countMetric("views");const likes=countMetric("likes");const comments=countMetric("comments");

  const hasPermission=selected?.scopes?.includes(YOUTUBE_ANALYTICS_SCOPE)??false;
  let report:YouTubeReportResult|null=null;
  if(selected&&hasPermission){
    try{
      const {data:privateAccount,error:privateError}=await createAdminClient().from("social_accounts")
        .select("id,platform,brand_id,provider_account_id,status,access_token_encrypted,refresh_token_encrypted,token_expires_at,refresh_token_expires_at,metadata")
        .eq("id",selected.id).eq("brand_id",chosenBrand.id).eq("platform","youtube").eq("status","connected")
        .maybeSingle();
      if(privateError||!privateAccount||privateAccount.provider_account_id!==selected.provider_account_id){
        report={ok:false,reason:"unavailable",message:"Unable to verify the YouTube account record."};
      } else {
        const token=await getValidSocialAccessToken(privateAccount);
        report=await fetchYouTubeChannelReport(token,selected.provider_account_id);
      }
    }catch{
      report={ok:false,reason:"permission",message:"YouTube authorization needs attention. Reconnect the channel."};
    }
  }
  const totals=report?.ok ? report.rows.reduce((acc,row)=>({
    views:acc.views+row.views,minutes:acc.minutes+row.estimatedMinutesWatched,
    gained:acc.gained+row.subscribersGained,lost:acc.lost+row.subscribersLost,
  }),{views:0,minutes:0,gained:0,lost:0}):null;

  return <main className="min-h-screen bg-[#f7f8fa] px-4 py-7 text-slate-900 sm:px-7">
    <div className="mx-auto max-w-6xl space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-5">
        <div><Link href="/dashboard/analytics" className="text-xs font-medium text-blue-700">← Analytics</Link>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight">YouTube analytics</h1>
          <p className="mt-1 text-sm text-slate-600">Connected-channel reports. Each brand stays separate.</p></div>
        <Link href={"/dashboard/social-accounts?brandId="+encodeURIComponent(chosenBrand.id)}
          className="rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800">Manage connection</Link>
      </header>
      {brands.length>1&&<nav className="flex flex-wrap gap-2" aria-label="Select brand">
        {brands.map(brand=><Link key={brand.id} href={"/dashboard/analytics/youtube?brand="+encodeURIComponent(brand.id)}
          aria-current={brand.id===chosenBrand.id?"page":undefined}
          className={"rounded-md border px-3 py-2 text-xs font-medium "+(brand.id===chosenBrand.id?"border-blue-300 bg-blue-50 text-blue-900":"border-slate-200 bg-white text-slate-700")}>{brand.name}</Link>)}
      </nav>}
      {accountError ? <p className="rounded-md border border-red-200 bg-white p-4 text-sm">YouTube connections could not be loaded.</p> :
       !selected ? <div className="rounded-md border border-slate-200 bg-white p-7"><h2 className="font-semibold">No connected YouTube channel</h2>
         <p className="mt-2 text-sm text-slate-600">Connect YouTube under this brand to import videos and view analytics.</p></div> :
       <>
        {accounts.length>1&&<nav className="flex flex-wrap gap-2" aria-label="Select YouTube channel">
          {accounts.map(account=><Link key={account.id} href={"/dashboard/analytics/youtube?brand="+encodeURIComponent(chosenBrand.id)+"&account="+encodeURIComponent(account.id)}
            aria-current={account.id===selected.id?"page":undefined}
            className={"rounded-md border px-3 py-2 text-xs "+(account.id===selected.id?"border-blue-300 bg-blue-50":"border-slate-200 bg-white")}>{account.account_name||"YouTube channel"}</Link>)}
        </nav>}
        <section className="rounded-md border border-slate-200 bg-white p-5">
          <h2 className="font-semibold">Existing videos · {selected.account_name||"YouTube"}</h2>
          <p className="mt-1 text-xs text-slate-500">Latest 100 imported videos, not channel lifetime totals. Missing metrics are not reported as zero.</p>
          {archiveError&&<p role="alert" className="mt-3 text-sm text-red-700">Imported video data is unavailable.</p>}
          <div className="mt-4 grid gap-3 sm:grid-cols-4">
            {([{label:"Imported videos",value:videos.length.toLocaleString("en-UG")},{label:"Views",value:views.available?formatted(views.sum):"—"},{label:"Likes",value:likes.available?formatted(likes.sum):"—"},{label:"Comments",value:comments.available?formatted(comments.sum):"—"}]).map(item=>
              <div key={item.label} className="rounded-md border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs text-slate-600">{item.label}</p><strong className="mt-2 block text-2xl">{item.value}</strong>
              </div>)}
          </div>
          <div className="mt-4 space-y-2">{videos.slice(0,10).map(video=>
            <div key={video.provider_post_id} className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-sm">
              <span className="max-w-xl truncate text-slate-700">{video.caption?.split("\n")[0]||"YouTube video"}</span>
              {video.permalink?.startsWith("https://www.youtube.com/watch?")&&<a className="text-xs font-medium text-blue-700" href={video.permalink} target="_blank" rel="noopener noreferrer">View on YouTube</a>}
            </div>)}
          </div>
        </section>
        <section className="rounded-md border border-slate-200 bg-white p-5">
          <h2 className="font-semibold">Channel performance · 28 days</h2>
          {!hasPermission?<p className="mt-3 text-sm text-amber-800">This connection does not include the YouTube Analytics permission. To show watch time and subscriber trends, authorize additional Google access.<br/><Link className="mt-3 inline-block rounded-md bg-blue-700 px-3 py-2 text-xs font-semibold text-white" href={"/api/social/oauth/youtube/start?brandId="+encodeURIComponent(chosenBrand.id)+"&analytics=1"}>Enable advanced analytics</Link></p>:
          report&&!report.ok?<p className="mt-3 text-sm text-amber-800">{report.message}</p>:
          report?.ok?<><p className="mt-1 text-xs text-slate-500">{report.startDate} to {report.endDate} · Data returned by Google</p>
            <div className="mt-4 grid gap-3 sm:grid-cols-4">
              {([{label:"Views",value:totals?.views??0},{label:"Watch time (hours)",value:Math.round((totals?.minutes??0)/60)},{label:"Subscribers gained",value:totals?.gained??0},{label:"Subscribers lost",value:totals?.lost??0}]).map(item=>
                <div key={item.label} className="rounded-md border border-slate-200 bg-slate-50 p-4"><p className="text-xs text-slate-600">{item.label}</p><strong className="mt-2 block text-xl">{formatted(item.value)}</strong></div>)}
            </div>
            {!report.rows.length&&<p className="mt-3 text-sm text-slate-600">Google returned no daily analytics rows for this date range.</p>}
          </>:<p className="mt-3 text-sm text-slate-600">Advanced analytics have not been requested.</p>}
        </section>
       </>}
    </div>
  </main>;
}
