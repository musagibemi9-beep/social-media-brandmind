import Link from "next/link";
import AppIcon from "@/components/app-icon";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getActiveWorkspace, listMyWorkspacesAndBrands } from "@/lib/workspaces/workspace-service";
import { acceptedPostLink } from "@/lib/publishing/provider-receipt-verification";
import VerifyReceiptButton from "./verify-receipt-button";
import VerifyOutstandingButton from "./verify-outstanding-button";

type Item={id:string;brand_id:string;title:string};
type Account={id:string;platform:string;account_name:string|null;username:string|null;profile_url:string|null;provider_account_id:string;status:string};
type Target={id:string;content_id:string;status:string;provider_post_id:string|null;published_at:string|null;
  social_accounts:Account|Account[]|null};
type CheckRow={content_target_id:string;state:"public_visible"|"provider_found"|"not_found"|"unverified";
  provider_permalink:string|null;provider_identity:string|null;message:string;checked_at:string};

function nameDiffers(brand:string,account:string):boolean{
  const words=(value:string)=>value.toLowerCase().replace(/[^a-z0-9]+/g," ").split(" ")
    .filter(w=>w.length>3&&!["services","development","microdevelopment","official"].includes(w));
  const left=words(brand),right=words(account);
  return left.length>0&&right.length>0&&!left.some(w=>right.includes(w));
}
function safeProfileLink(value:string|null,platform:string):string|null{
  if(!value)return null;
  try{
    const u=new URL(value);
    const allowed:Record<string,string[]>={
      facebook:["facebook.com","www.facebook.com","m.facebook.com"],
      instagram:["instagram.com","www.instagram.com"],
      linkedin:["linkedin.com","www.linkedin.com"],
      bluesky:["bsky.app"],
      x:["x.com","www.x.com","twitter.com","www.twitter.com"],
    };
    return u.protocol==="https:"&&!u.username&&!u.password&&
      (allowed[platform]??[]).includes(u.hostname.toLowerCase())?u.toString():null;
  }catch{return null;}
}
export default async function PublishingVisibilityPage(){
  const supabase=await createClient();
  const {data:claims,error:authError}=await supabase.auth.getClaims();
  if(authError||!claims?.claims?.sub)return <main className="p-8">Authentication required.</main>;
  const workspaces=await listMyWorkspacesAndBrands();
  const workspace=await getActiveWorkspace(workspaces);
  const brands=workspace?.brands??[];
  const brandIds=brands.map(b=>b.id);
  const brandById=new Map(brands.map(b=>[b.id,b.name]));
  if(!workspace||!brandIds.length)return <main className="p-8">
    <h1 className="text-lg font-semibold">No brands in this workspace</h1>
    <Link href="/dashboard/brands">Manage brands</Link>
  </main>;

  const {data:contents,error:contentError}=await supabase.from("content_items")
    .select("id,brand_id,title").in("brand_id",brandIds)
    .order("updated_at",{ascending:false}).limit(200);
  const items=(contents??[]) as Item[];
  const byId=new Map(items.map(item=>[item.id,item]));
  const ids=items.map(i=>i.id);
  const {data:targets,error:targetError}=ids.length
    ?await supabase.from("content_targets")
      .select("id,content_id,status,provider_post_id,published_at,social_accounts(id,platform,account_name,username,profile_url,provider_account_id,status)")
      .in("content_id",ids).eq("status","published").order("published_at",{ascending:false}).limit(80)
    :{data:[],error:null};
  const receiptBackendConfigured=Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY);
  let recentChecks:CheckRow[]=[];
  let verificationReadError=false;
  if(receiptBackendConfigured){
    try{
      const history=await createAdminClient().from("publishing_visibility_checks")
        .select("content_target_id,state,provider_permalink,provider_identity,message,checked_at")
        .in("brand_id",brandIds).order("checked_at",{ascending:false}).limit(250);
      recentChecks=(history.data??[]) as CheckRow[];
      verificationReadError=Boolean(history.error);
    }catch{
      // A missing or unavailable verification backend must not hide published
      // destinations that the signed-in workspace member may legitimately see.
      verificationReadError=true;
    }
  }
  const verificationAvailable=receiptBackendConfigured&&!verificationReadError;
  const latest=new Map<string,CheckRow>();
  for(const h of recentChecks){
    if(!latest.has(h.content_target_id))latest.set(h.content_target_id,h);
  }
  const rows=(targets??[]) as Target[];
  const confirmed=rows.filter(t=>latest.get(t.id)?.state==="public_visible").length;
  const notFound=rows.filter(t=>latest.get(t.id)?.state==="not_found").length;
  const outstandingIds=rows.filter(t=>!latest.has(t.id)).map(t=>t.id);
  const connectionAttention=rows.filter(t=>{
    const a=Array.isArray(t.social_accounts)?t.social_accounts[0]:t.social_accounts;
    return !a||a.status!=="connected";
  }).length;

  return <main className="bm-visibility-page ar-theme-surface min-h-screen bg-[#0b0d15] px-4 py-7 text-white sm:px-7">
    <div className="mx-auto max-w-[1200px]">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-6">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[.2em] text-violet-300">Publishing integrity</p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">Verify published destinations</h1>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-white/55">
            A provider acceptance receipt is not the same as a publicly visible post. Inspect the exact social account used and verify the provider receipt without reposting.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Link href="/dashboard/analytics" className="bm-visibility-navigation inline-flex items-center gap-1.5"><AppIcon name="arrow-left" size={14}/> Analytics</Link>
          <Link href="/dashboard/social-accounts" className="bm-visibility-navigation inline-flex items-center gap-1.5"><AppIcon name="users" size={14}/> Accounts</Link>
          {verificationAvailable&&<VerifyOutstandingButton targetIds={outstandingIds} outstanding={outstandingIds.length}/>}
        </div>
      </header>
      {!verificationAvailable&&(
        <div className="bm-visibility-service-status mt-5" role="status">
          <strong>Provider verification is currently unavailable</strong>
          <span>Published destination records are still shown. Previous visibility checks and new verification actions need the private server-side verification service; they are not counted as failures.</span>
        </div>
      )}
      <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          {label:"Provider-accepted destinations",count:rows.length},
          {label:"Publicly verified",count:confirmed},
          {label:"Reported not found",count:notFound},
          {label:"Disconnected destinations",count:connectionAttention},
        ].map(item=><div key={item.label} className="rounded-2xl border border-white/10 bg-white/[.04] p-4">
          <p className="text-xs text-white/50">{item.label}</p>
          <strong className="mt-2 block text-2xl">{item.count}</strong>
        </div>)}
      </div>
      <p className="mt-4 rounded-xl border border-amber-200/25 bg-amber-200/[.05] px-4 py-3 text-xs leading-5 text-amber-100">
        <strong>Check the destination, not just the BrandMind folder.</strong> A post organized under one brand may have been sent to an entirely different connected Facebook Page, Instagram profile or LinkedIn account. Checking visibility is read-only; results are recorded separately from publishing history.
      </p>
      {(contentError||targetError||verificationReadError)&&
        <p className="mt-4 text-xs text-rose-200">Some publishing records could not be loaded. Refresh this page.</p>}
      <div className="mt-6 grid gap-4 md:grid-cols-2">
        {rows.map(row=>{
          const item=byId.get(row.content_id);
          const account=Array.isArray(row.social_accounts)?row.social_accounts[0]:row.social_accounts;
          const brand=item?brandById.get(item.brand_id)??"Brand":"Brand";
          const destination=account?.account_name?.trim()||account?.username||"Unknown destination";
          const mismatched=account?nameDiffers(brand,destination):false;
          const connectionNeedsAttention=!account||account.status!=="connected";
          const prior=latest.get(row.id);
          const last=prior?{
            state:prior.state,providerPermalink:prior.provider_permalink,
            providerIdentity:prior.provider_identity,message:prior.message,
            checkedAt:prior.checked_at,
          }:null;
          const originalLink=account&&row.provider_post_id
            ?acceptedPostLink(account.platform,row.provider_post_id,account.provider_account_id):null;
          const profile=account?safeProfileLink(account.profile_url,account.platform):null;
          return <article key={row.id} className="rounded-2xl border border-white/10 bg-white/[.035] p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="rounded-lg bg-white/[.06] px-2.5 py-1 text-[10px] font-semibold">{brand}</span>
              <span className="text-[10px] text-white/40">Provider accepted · {row.published_at?new Date(row.published_at).toLocaleString("en-UG"):"Date unknown"}</span>
            </div>
            <h2 className="mt-3 text-sm font-semibold">{item?.title||"Untitled content"}</h2>
            <div className="mt-3 rounded-xl border border-white/10 bg-black/20 p-3">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-white/40">Actual selected destination</p>
              <p className="mt-1 text-sm font-semibold">{account?.platform.toUpperCase()||"Platform"} · {destination}</p>
              {account&&<p className="mt-1 break-all text-[11px] text-white/45">Provider account ID: {account.provider_account_id}</p>}
              {connectionNeedsAttention&&<p className="mt-2 text-xs leading-5 text-amber-100">
                This destination is {account?.status??"missing"} in BrandMind. The stored publishing receipt remains intact, but an authenticated provider check may be inconclusive until the account is reconnected. Do not republish without checking the native post first.
              </p>}
              {mismatched&&<p className="mt-2 text-xs leading-5 text-amber-100">
                Destination name differs from the BrandMind brand. Confirm this is the Page or profile you intended.
              </p>}
              <div className="mt-2 flex flex-wrap gap-3 text-xs">
                {profile&&<a href={profile} rel="noopener noreferrer" target="_blank" className="text-cyan-200 underline">Open destination profile</a>}
                {originalLink&&<a href={originalLink} rel="noopener noreferrer" target="_blank" className="text-cyan-200 underline">Open recorded post link (unverified)</a>}
              </div>
            </div>
            {verificationAvailable
              ? <VerifyReceiptButton targetId={row.id} initial={last} savedAccountName={destination}/>
              : <p className="mt-3 text-xs leading-5 text-amber-100/90">Verification is paused here. Open the recorded provider link to inspect the post directly; BrandMind will not mark this as verified or republish it.</p>}
          </article>;
        })}
      </div>
      {!rows.length&&<div className="mt-6 rounded-2xl border border-dashed border-white/15 p-8 text-sm text-white/50">
        No recorded provider-accepted posts were found in this workspace.
      </div>}
      <p className="mt-5 text-xs leading-5 text-white/40">
        Recent records only: the dashboard displays up to 80 published destinations from the latest 200 content items.
        “Provider found” may require account credentials and does not prove unrestricted public visibility.
        Missing posts are never automatically republished.
      </p>
    </div>
  </main>;
}
