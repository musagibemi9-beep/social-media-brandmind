import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getActiveWorkspace,listMyWorkspacesAndBrands } from "@/lib/workspaces/workspace-service";
import UncertainPublishingResolutionForm from "./uncertain-resolution-form";
import { getRecordedRetryBlock } from "@/lib/publishing/uncertain-publish";
import { getProviderFailureAdvice } from "@/lib/publishing/provider-error-guidance";

type ContentRow = {id:string;brand_id:string;title:string;brands:{name:string}|{name:string}[]|null};
type AccountRow = {platform:string;account_name:string|null;username:string|null;profile_url:string|null};

export default async function PublishingRecoveryPage() {
  const supabase=await createClient();
  const {data:claims,error:authError}=await supabase.auth.getClaims();
  if(authError||!claims?.claims?.sub)return <main className="p-8">Sign in to review publishing recovery.</main>;
  const workspaces=await listMyWorkspacesAndBrands();
  const workspace=await getActiveWorkspace(workspaces);
  const brandIds=(workspace?.brands??[]).map(brand=>brand.id);
  if(!workspace||!brandIds.length)return (
    <main className="p-8 text-zinc-900">
      <h1 className="text-xl font-bold">No brand in this workspace</h1>
      <Link href="/dashboard/brands">Manage brands</Link>
    </main>
  );
  const {data:membership}=await supabase.from("workspace_members").select("role")
    .eq("workspace_id",workspace.id).eq("user_id",claims.claims.sub).maybeSingle();
  const canResolve=membership?.role==="owner"||membership?.role==="admin";
  const {data:rawItems,error:contentError}=await supabase.from("content_items")
    .select("id,brand_id,title,brands(name)")
    .in("brand_id",brandIds).order("updated_at",{ascending:false}).limit(300);
  const items=(rawItems??[]) as ContentRow[];
  const byId=new Map(items.map(item=>[item.id,item]));
  const cutoff=new Date(Date.now()-10*60_000).toISOString();
  // Scope by the parent brand on every query, independently of recent-content limits.
  const [uncertainResponse,failedResponse]=await Promise.all([
    supabase.from("content_targets")
      .select("id,content_id,updated_at,last_error,status,provider_post_id,published_at,content_items!inner(id,brand_id,title,brands(name)),social_accounts(platform,account_name,username,profile_url)",{count:"exact"})
      .in("content_items.brand_id",brandIds).eq("status","publishing")
      .lte("updated_at",cutoff).order("updated_at",{ascending:true}).limit(50),
    supabase.from("content_targets")
      .select("id,content_id,updated_at,last_error,status,provider_post_id,published_at,content_items!inner(id,brand_id,title,brands(name)),social_accounts(platform,account_name,username,profile_url)",{count:"exact"})
      .in("content_items.brand_id",brandIds).eq("status","failed")
      .order("updated_at",{ascending:false}).limit(30)
  ]);
  const {data:targets,error:targetError,count:uncertainCount}=uncertainResponse;
  const {data:failedTargets,error:failedError,count:failedCount}=failedResponse;
  for(const target of [...(targets??[]),...(failedTargets??[])]){
    const parent=(Array.isArray(target.content_items)?target.content_items[0]:target.content_items) as ContentRow|null;
    if(parent)byId.set(parent.id,parent);
  }
  const {data:history,error:historyError}=await createAdminClient()
    .from("publishing_manual_resolutions")
    .select("id,content_target_id,content_id,brand_id,resolution,evidence_url,explanation,resolved_at")
    .in("brand_id",brandIds).order("resolved_at",{ascending:false}).limit(10);

  return <main className="bm-publishing-recovery-page min-h-screen bg-[#0b0d15] px-4 py-7 text-white sm:px-7">
    <div className="mx-auto max-w-5xl">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/10 pb-5">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[.2em] text-violet-300">Publishing reliability</p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight">Unconfirmed posts</h1>
          <p className="mt-2 max-w-2xl text-sm text-white/55">Resolve provider timeouts and stuck publishing attempts without creating duplicate posts. Every decision is audited.</p>
        </div>
        <Link href="/dashboard/content" className="rounded-xl border border-white/15 px-4 py-2 text-sm font-semibold text-white/75">Back to Library</Link>
      </div>
      <div className="mt-5 grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-white/10 bg-white/[.035] p-4"><p className="text-xs text-white/50">Needs verification</p><strong className="mt-2 block text-2xl">{targetError||uncertainCount===null?"Unavailable":uncertainCount}</strong></div>
        <div className="rounded-2xl border border-white/10 bg-white/[.035] p-4"><p className="text-xs text-white/50">Minimum processing age</p><strong className="mt-2 block text-2xl">10 min</strong></div>
        <div className="rounded-2xl border border-white/10 bg-white/[.035] p-4"><p className="text-xs text-white/50">Manual history</p><strong className="mt-2 block text-2xl">{history?.length??0}</strong></div>
      </div>
      <p className="mt-4 rounded-xl border border-amber-200/20 bg-amber-200/[.05] p-4 text-xs leading-5 text-amber-100/90">
        An API timeout does not prove a post failed. Open the connected provider account, check for the exact post and record what you find. Never blindly retry an unconfirmed attempt.
      </p>
      {(contentError||targetError||failedError||historyError)&&
        <p className="mt-5 rounded-xl border border-red-300/30 p-4 text-sm text-red-200">Some publishing data could not be loaded. Refresh the page.</p>}
      {targetError ? <p className="mt-5 text-sm text-red-200">Unconfirmed destinations could not be loaded.</p> : !targets?.length ? (
        <section className="mt-5 rounded-2xl border border-dashed border-white/15 p-9 text-center">
          <h2 className="text-base font-semibold">No stuck publishing attempts found in this workspace</h2>
          <p className="mt-2 text-sm text-white/50">Destinations appear here only after being in publishing for over ten minutes.</p>
        </section>
      ) : <div className="mt-5 space-y-4">
        {targets.map(target=>{
          const item=byId.get(target.content_id);
          const rawAccount=target.social_accounts;
          const account=(Array.isArray(rawAccount)?rawAccount[0]:rawAccount) as AccountRow|null;
          const brandRaw=item?.brands;
          const brand=Array.isArray(brandRaw)?brandRaw[0]?.name:brandRaw?.name;
          const profileUrl=account?.profile_url && /^https:\/\//i.test(account.profile_url)?account.profile_url:null;
          return <section key={target.id} className="rounded-2xl border border-white/10 bg-white/[.03] p-5">
            <div className="flex flex-wrap justify-between gap-2">
              <div><p className="text-xs text-violet-200/70">{brand??"Brand"} · {account?.platform??"Social account"}</p>
                <h2 className="mt-2 text-base font-semibold">{item?.title??"Untitled content"}</h2>
                <p className="mt-1 text-xs text-white/50">{account?.account_name??account?.username??"Account"} · Last activity {new Date(target.updated_at).toLocaleString("en-UG")}</p>
              </div>
              <span className="h-fit rounded-lg border border-amber-300/20 px-2.5 py-1 text-[11px] font-semibold text-amber-200">Verification required</span>
            </div>
            {target.last_error&&<p className="mt-3 text-xs text-white/60">{target.last_error}</p>}
            {profileUrl&&<a href={profileUrl} target="_blank" rel="noopener noreferrer"
              className="mt-3 inline-block text-xs font-semibold text-cyan-200 underline underline-offset-2">Open connected profile to inspect →</a>}
            {canResolve?<UncertainPublishingResolutionForm targetId={target.id} platform={account?.platform??""}/>:
              <p className="mt-4 text-xs text-white/60">Only workspace owners or admins can record a verified outcome.</p>}
          </section>;
        })}
      </div>}
      {uncertainCount!==null&&uncertainCount>50&&<p className="mt-3 text-sm text-white/60">Showing the oldest 50 of {uncertainCount} unconfirmed destinations. Resolve verified outcomes to reveal more.</p>}
      <section className="mt-9" aria-labelledby="failed-destination-title">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[.16em] text-violet-200/65">Recorded provider failures</p>
            <h2 id="failed-destination-title" className="mt-2 text-lg font-semibold">Failed destinations</h2>
            <p className="mt-1 max-w-xl text-xs leading-5 text-white/50">
              Read-only troubleshooting. These entries are not automatically retried or republished.
            </p>
          </div>
          <Link href="/dashboard/publishing/certification" className="rounded-xl border border-white/15 px-3.5 py-2.5 text-xs font-semibold text-cyan-200 hover:bg-white/5">
            Check media readiness
          </Link>
        </div>
        {failedError?<p className="mt-4 text-sm text-red-200">Failed destinations could not be loaded.</p>:failedTargets?.length? <div className="mt-4 space-y-3">
          {failedTargets.map(target=>{
            const item=byId.get(target.content_id);
            const raw=target.social_accounts;
            const account=(Array.isArray(raw)?raw[0]:raw) as AccountRow|null;
            const advice=getProviderFailureAdvice(account?.platform??"",target.last_error);
            const retryBlock=getRecordedRetryBlock({providerPostId:target.provider_post_id,publishedAt:target.published_at,lastError:target.last_error});
            return <article key={target.id} className="rounded-2xl border border-white/10 bg-white/[.035] p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-medium text-violet-200/75">{account?.platform?.toUpperCase()??"Platform"} · {account?.account_name||account?.username||"Connected destination"}</p>
                  <h3 className="mt-2 text-sm font-semibold">{item?.title??"Saved post"}</h3>
                  <p className="mt-1 text-[11px] text-white/40">{new Date(target.updated_at).toLocaleString("en-UG",{timeZone:"Africa/Kampala"})}</p>
                </div>
                <span className="rounded-lg border border-rose-200/25 bg-rose-300/[.07] px-2.5 py-1 text-[10px] font-semibold text-rose-200">{retryBlock?"Verification required":"Recorded failure"}</span>
              </div>
              <div className="mt-4 border-l-2 border-amber-300/50 pl-3">
                <p className="text-sm font-semibold text-amber-100">{advice.headline}</p>
                <p className="mt-1 text-xs leading-5 text-white/65">{advice.action}</p>
              </div>
              {target.last_error&&<p className="mt-3 break-words text-[11px] leading-5 text-white/45">Recorded provider error: {target.last_error}</p>}
              <p className="mt-3 text-[11px] text-white/70">{retryBlock??"No automated retry is initiated. Review the original content before making another publishing decision."}</p>
            </article>;
          })}
        </div>:<div className="mt-4 rounded-2xl border border-dashed border-white/15 px-5 py-7 text-sm text-white/50">
          No failed destinations found in this workspace.
        </div>}
      </section>
      {failedCount!==null&&failedCount>30&&<p className="mt-3 text-sm text-white/60">Showing the latest 30 of {failedCount} failed destinations.</p>}
      <section className="mt-8">
        <h2 className="text-base font-semibold">Recent manual resolutions</h2>
        <p className="mt-1 text-xs text-white/45">Human attestations, not provider API receipts. A record is retained for every completed verification.</p>
        <div className="mt-3 overflow-hidden rounded-2xl border border-white/10">
          {history?.length ? history.map(record=>
            <div key={record.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-4 py-3 last:border-0">
              <div className="min-w-0">
                <p className="text-sm font-semibold">{byId.get(record.content_id)?.title??"Content post"} · <span className={record.resolution==="published"?"text-emerald-300":"text-amber-300"}>{record.resolution==="published"?"Confirmed live":"Confirmed absent"}</span></p>
                <p className="mt-1 text-xs text-white/50">{record.explanation} · {new Date(record.resolved_at).toLocaleString("en-UG")}</p>
              </div>
              {record.evidence_url&&<a className="text-xs text-cyan-200 underline" href={record.evidence_url} target="_blank" rel="noopener noreferrer">Post evidence</a>}
            </div>
          ) : <p className="px-4 py-7 text-sm text-white/50">No manual resolutions recorded yet.</p>}
        </div>
      </section>
    </div>
  </main>;
}
