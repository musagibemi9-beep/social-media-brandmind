import Link from "next/link";
import AppIcon from "@/components/app-icon";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getActiveWorkspace,listMyWorkspacesAndBrands } from "@/lib/workspaces/workspace-service";
import UncertainPublishingResolutionForm from "./uncertain-resolution-form";
import { getRecordedRetryBlock } from "@/lib/publishing/uncertain-publish";
import { getProviderFailureAdvice } from "@/lib/publishing/provider-error-guidance";

type ContentRow = {id:string;brand_id:string;title:string;brands:{name:string}|{name:string}[]|null};
type AccountRow = {platform:string;account_name:string|null;username:string|null;profile_url:string|null};

function uncertainCutoffIso(): string {
  return new Date(Date.now() - 10 * 60_000).toISOString();
}

export default async function PublishingRecoveryPage() {
  const supabase=await createClient();
  const {data:claims,error:authError}=await supabase.auth.getClaims();
  if(authError||!claims?.claims?.sub)return <main className="p-8">Sign in to review publishing recovery.</main>;
  const workspaces=await listMyWorkspacesAndBrands();
  const workspace=await getActiveWorkspace(workspaces);
  const brandIds=(workspace?.brands??[]).filter(brand=>brand.status!=="archived").map(brand=>brand.id);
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
  const cutoff=uncertainCutoffIso();
  // Scope by the parent brand on every query, independently of recent-content limits.
  const [uncertainResponse,failedResponse]=await Promise.all([
    supabase.from("content_targets")
      .select("id,content_id,updated_at,last_error,status,provider_post_id,published_at,content_items!inner(id,brand_id,title,brands(name)),social_accounts(platform,account_name,username,profile_url)",{count:"exact"})
      .in("content_items.brand_id",brandIds)
      .or(`status.eq.needs_review,and(status.eq.publishing,updated_at.lte.${cutoff})`)
      .order("updated_at",{ascending:true}).limit(50),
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

  const actionClass="ar-recovery-action";
  const date=(value:string)=>new Date(value).toLocaleString("en-UG",{timeZone:"Africa/Kampala",dateStyle:"medium",timeStyle:"short"});
  return <main className="ar-recovery ar-theme-surface">
    <div className="ar-recovery-inner">
      <header className="ar-recovery-heading"><div><h1>Publishing</h1><p>Needs attention</p></div><Link href="/dashboard/content" className={actionClass}><AppIcon name="layout-grid" size={14}/> Library</Link></header>
      <div className="ar-recovery-stats">
        <div><span>Check posts</span><strong>{targetError||uncertainCount===null?"—":uncertainCount}</strong></div>
        <div><span>Failed</span><strong>{failedError||failedCount===null?"—":failedCount}</strong></div>
      </div>
      {(contentError||targetError||failedError||historyError)&&<p role="alert" className="ar-recovery-error">Some items could not load. Refresh to try again.</p>}
      <section className="ar-recovery-section">
        <h2>Check posts</h2>
        {targetError?<p className="ar-recovery-empty">Unavailable</p>:!targets?.length?<p className="ar-recovery-empty">All clear.</p>:targets.map(target=>{
          const item=byId.get(target.content_id);
          const account=(Array.isArray(target.social_accounts)?target.social_accounts[0]:target.social_accounts) as AccountRow|null;
          const advice=getProviderFailureAdvice(account?.platform??"",target.last_error);
          const contentHref="/dashboard/content-studio?contentId="+encodeURIComponent(target.content_id);
          const profileUrl=account?.profile_url&&/^https:\/\//i.test(account.profile_url)?account.profile_url:null;
          return <article className="ar-recovery-item" key={target.id}>
            <div className="ar-recovery-row"><div><p className="ar-recovery-meta">{account?.platform??"Channel"} · {account?.account_name??account?.username??"Account"}</p><h3>{item?.title??"Untitled post"}</h3><p className="ar-recovery-meta">{date(target.updated_at)}</p>{advice.category!=="unknown"&&<p className="ar-recovery-meta">{advice.headline}</p>}</div><span className="ar-recovery-status" data-kind="check">Check post</span></div>
            <div className="ar-recovery-actions">{profileUrl&&<a href={profileUrl} target="_blank" rel="noopener noreferrer" className={actionClass}><AppIcon name="external-link" size={14}/> Open profile</a>}<Link href={contentHref} className={actionClass}><AppIcon name="pencil" size={14}/> {advice.category==="media"?"Fix media":"View post"}</Link>{!canResolve&&<span className="ar-recovery-meta">Ask your workspace admin to confirm.</span>}</div>
            {canResolve&&<details className="ar-recovery-confirm"><summary>Confirm status</summary><UncertainPublishingResolutionForm targetId={target.id} platform={account?.platform??""}/></details>}
          </article>;
        })}
        {uncertainCount!==null&&uncertainCount>50&&<p className="ar-recovery-meta">Showing 50 of {uncertainCount}</p>}
      </section>
      <section className="ar-recovery-section">
        <h2>Failed posts</h2>
        {failedError?<p className="ar-recovery-empty">Unavailable</p>:!failedTargets?.length?<p className="ar-recovery-empty">No failed posts.</p>:failedTargets.map(target=>{
          const item=byId.get(target.content_id);
          const account=(Array.isArray(target.social_accounts)?target.social_accounts[0]:target.social_accounts) as AccountRow|null;
          const advice=getProviderFailureAdvice(account?.platform??"",target.last_error);
          const retryBlock=getRecordedRetryBlock({providerPostId:target.provider_post_id,publishedAt:target.published_at,lastError:target.last_error});
          const check=Boolean(retryBlock)||advice.category==="unconfirmed";
          const authorization=advice.category==="authorization"||/permission\(s\)|permissions? must be granted|authorization refresh failed|OAuthException.*code=190/i.test(target.last_error??"");
          const status=check?"Check post":authorization?"Check connection":advice.category==="media"?"Check media":advice.category==="billing"||advice.category==="rate_limit"?"Channel limit":"Failed";
          const contentHref="/dashboard/content-studio?contentId="+encodeURIComponent(target.content_id);
          const profileUrl=account?.profile_url&&/^https:\/\//i.test(account.profile_url)?account.profile_url:null;
          return <article key={target.id} className="ar-recovery-item">
            <div className="ar-recovery-row"><div><p className="ar-recovery-meta">{account?.platform??"Channel"} · {account?.account_name??account?.username??"Account"}</p><h3>{item?.title??"Saved post"}</h3><p className="ar-recovery-meta">{date(target.updated_at)}</p>{advice.category!=="unknown"&&<p className="ar-recovery-meta">{advice.headline}</p>}</div><span className="ar-recovery-status" data-kind={check?"check":"failed"}>{status}</span></div>
            <div className="ar-recovery-actions">{check?(profileUrl?<a href={profileUrl} target="_blank" rel="noopener noreferrer" className={actionClass}><AppIcon name="external-link" size={14}/> Open profile</a>:<Link href="/dashboard/social-accounts" className={actionClass}><AppIcon name="users" size={14}/> Accounts</Link>):authorization?<Link href="/dashboard/social-accounts" className={actionClass}><AppIcon name="shield" size={14}/> Check connection</Link>:advice.category==="media"?<Link href={contentHref} className={actionClass}><AppIcon name="pencil" size={14}/> Edit post</Link>:<Link href={contentHref} className={actionClass}><AppIcon name="eye" size={14}/> View post</Link>}</div>
          </article>;
        })}
        {failedCount!==null&&failedCount>30&&<p className="ar-recovery-meta">Showing 30 of {failedCount}</p>}
      </section>
      {!!history?.length&&<details className="ar-recovery-history"><summary>History</summary>{history.map(record=><div key={record.id} className="ar-recovery-row ar-recovery-history-row"><div><strong>{byId.get(record.content_id)?.title??"Post"}</strong><p className="ar-recovery-meta">{date(record.resolved_at)} · {record.resolution==="published"?"Confirmed published":"Confirmed absent"}</p></div>{record.evidence_url&&/^https:\/\//i.test(record.evidence_url)&&<a href={record.evidence_url} target="_blank" rel="noopener noreferrer" className={actionClass}><AppIcon name="external-link" size={14}/> View post</a>}</div>)}</details>}
    </div>
  </main>;
}
