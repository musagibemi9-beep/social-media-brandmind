import Link from "next/link";
import AppIcon from "@/components/app-icon";
import { createClient } from "@/lib/supabase/server";
import { getActiveWorkspace, listMyWorkspacesAndBrands } from "@/lib/workspaces/workspace-service";
import { PUBLISHING_ADAPTER_CAPABILITIES } from "@/lib/social/publishing-capabilities";
import { getPublishingAccessSummary } from "@/lib/social/publishing-access";
import MediaReadinessInspector from "./media-readiness-inspector";

type Account = {
  id:string;brand_id:string;platform:string;account_name:string|null;
  username:string|null;status:string;scopes:unknown;
  metadata:Record<string,unknown>|null;
};
type Post = {
  id:string;title:string;brand_id:string;media_urls:unknown;
};

export default async function PublishingCertificationPage() {
  const supabase=await createClient();
  const {data:claims,error:authError}=await supabase.auth.getClaims();
  if(authError||!claims?.claims?.sub) return <main className="p-8">Sign in to inspect provider certification.</main>;
  const workspaces=await listMyWorkspacesAndBrands();
  const workspace=await getActiveWorkspace(workspaces);
  const brands=workspace?.brands??[];
  const brandIds=brands.map(x=>x.id);
  const brandNames=new Map(brands.map(x=>[x.id,x.name]));
  if(!workspace||!brandIds.length) return <main className="p-8">
    <h1 className="text-xl font-semibold">Provider certification</h1>
    <p className="mt-3">Create a brand first to inspect publishing connectors.</p>
    <Link href="/dashboard/brands">Manage brands</Link>
  </main>;

  const [accountsRes,contentRes]=await Promise.all([
    supabase.from("social_accounts")
      .select("id,brand_id,platform,account_name,username,status,scopes,metadata")
      .in("brand_id",brandIds).order("created_at",{ascending:false}).limit(250),
    supabase.from("content_items")
      .select("id,title,brand_id,media_urls")
      .in("brand_id",brandIds).order("updated_at",{ascending:false}).limit(60),
  ]);
  const accounts=((accountsRes.data??[]) as Account[]).filter(a=>a.metadata?.brandmindArchived!==true);
  const accountIds=accounts.map(x=>x.id);
  const {data:targetRows,error:targetsError}=accountIds.length
    ?await supabase.from("content_targets")
      .select("social_account_id,status").in("social_account_id",accountIds).limit(1000)
    :{data:[],error:null};
  const publishedByAccount=new Map<string,number>();
  for(const row of targetRows??[])if(row.status==="published"){
    publishedByAccount.set(row.social_account_id,(publishedByAccount.get(row.social_account_id)??0)+1);
  }
  const posts=((contentRes.data??[]) as Post[])
    .filter(p=>Array.isArray(p.media_urls)&&p.media_urls.length>0).slice(0,8);
  const healthy=accounts.filter(a=>a.status==="connected").length;
  const permissionAttention=accounts.filter(a=>getPublishingAccessSummary(a).state==="permission_required").length;

  return <main className="bm-publishing-certification-page ar-theme-surface min-h-[calc(100vh-4.25rem)] bg-[#0b0d15] px-4 py-7 text-white sm:px-7">
    <div className="mx-auto max-w-[1200px]">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-6">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[.2em] text-violet-200/65">P1 · Publishing reliability</p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">Provider certification</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-white/50">
            Verify media readiness, inspect the recorded publishing permissions and track what is still needed before any provider can be declared live-certified.
          </p>
        </div>
        <Link href="/dashboard/social-accounts" className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 px-3.5 py-2 text-xs font-semibold text-white/75">
          <AppIcon name="users" size={14}/> Manage accounts
        </Link>
      </header>

      <section className="mt-5 grid gap-3 sm:grid-cols-3" aria-label="Certification summary">
        {[
          {label:"Connected accounts",value:healthy},
          {label:"Permission gaps recorded",value:permissionAttention},
          {label:"Live-certified adapters",value:0},
        ].map(card=><div key={card.label} className="rounded-2xl border border-white/10 bg-white/[.04] px-5 py-4">
          <p className="text-xs text-white/50">{card.label}</p>
          <strong className="mt-2 block text-2xl">{card.value}</strong>
        </div>)}
      </section>
      <p className="mt-4 rounded-xl border border-amber-200/20 bg-amber-200/[.055] px-4 py-3 text-xs leading-5 text-amber-100/85">
        <strong>Certification pending:</strong> Offline adapter tests do not prove live provider permissions, media delivery, quotas or native post receipts. No test-account publications are performed by this dashboard. A previously recorded successful destination does not automatically certify the connector.
      </p>

      <section className="mt-7" aria-label="Publishing adapters">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold">Publishing adapter coverage</h2>
            <p className="mt-1 text-xs text-white/45">Capabilities are derived from the code&apos;s supported publishing paths.</p>
          </div>
          <a href="https://github.com/musagibemi9-beep/social-media-brandmind/blob/main/docs/P1_PROVIDER_CERTIFICATION.md"
            target="_blank" rel="noopener noreferrer" className="text-xs font-semibold text-cyan-200 underline underline-offset-2">
            Certification checklist
          </a>
        </div>
        <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {PUBLISHING_ADAPTER_CAPABILITIES.map(cap=>{
            const connectedAccounts=accounts.filter(a=>a.platform===cap.platform);
            const recordedPosts=connectedAccounts.reduce((sum,a)=>sum+(publishedByAccount.get(a.id)??0),0);
            return <article key={cap.platform} className="rounded-2xl border border-white/10 bg-white/[.035] p-5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-white/50">{cap.platform.toUpperCase()}</p>
                  <h3 className="mt-1 text-base font-semibold">{cap.displayName}</h3>
                </div>
                <span className="rounded-lg border border-amber-200/20 bg-amber-200/[.05] px-2 py-1 text-[10px] font-semibold text-amber-200">
                  Live test pending
                </span>
              </div>
              <p className="mt-3 text-xs leading-5 text-white/60">{cap.notes}</p>
              <div className="mt-4 flex flex-wrap gap-2 text-[11px]">
                <span className="inline-flex items-center gap-1 rounded-lg bg-white/[.06] px-2 py-1">{cap.textOnly?<><AppIcon name="check" size={12}/> Text</>:<><AppIcon name="film" size={12}/> Media required</>}</span>
                <span className="rounded-lg bg-white/[.06] px-2 py-1">{cap.maxImages?String(cap.maxImages)+" images max":"No images"}</span>
                <span className="rounded-lg bg-white/[.06] px-2 py-1">{cap.videoSupported?"Video adapter":"Video not built"}</span>
              </div>
              <p className="mt-3 text-xs text-white/40">{connectedAccounts.length} linked account{connectedAccounts.length!==1?"s":""} · {recordedPosts} previously recorded successful destinations</p>
              {connectedAccounts.length>0 && <div className="mt-3 space-y-2 border-t border-white/10 pt-3">
                {connectedAccounts.slice(0,8).map(account=>{
                  const access=getPublishingAccessSummary(account);
                  return <div key={account.id} className="rounded-lg bg-black/20 p-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-semibold">{account.account_name??account.username??"Connected account"}</span>
                      <span className={"text-[10px] font-semibold "+
                        (access.state==="connected"?"text-emerald-300":access.state==="needs_connection"?"text-red-200":"text-amber-200")}>
                        {access.state==="connected"?"Scopes recorded":access.state==="permission_required"?"Permissions needed":access.state==="needs_connection"?"Reconnect":"Verify access"}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-white/40">
                      {brandNames.get(account.brand_id)??"Brand"} · {access.message}
                    </p>
                    {access.missingScopes.length>0&&<p className="mt-1 text-[11px] text-amber-200/90">
                      Missing: {access.missingScopes.join(", ")}
                    </p>}
                  </div>;
                })}
                {connectedAccounts.length>8&&<p className="text-[11px] text-white/45">+ {connectedAccounts.length-8} additional accounts. View all in Accounts.</p>}
              </div>}
            </article>;
          })}
        </div>
        {(accountsRes.error||targetsError)&&<p className="mt-3 text-xs text-red-200">
          Some account or historical target information could not be loaded.
        </p>}
        <p className="mt-2 text-[11px] text-white/35">Historical target counts show at most 1,000 visible records across this workspace; they are not a certification measurement.</p>
      </section>

      <section className="mt-8" aria-label="Media readiness">
        <div>
          <h2 className="text-base font-semibold">Media readiness inspection</h2>
          <p className="mt-1 max-w-3xl text-xs leading-5 text-white/50">
            Inspect the latest stored posts. BrandMind fetches only a bounded byte sample from its own public media-storage host, verifies file signatures and size, and reports unsupported files. External hosts remain unverified instead of being fetched.
          </p>
        </div>
        {contentRes.error&&<p className="mt-3 text-xs text-red-200">Content could not be loaded for inspection.</p>}
        {posts.length ? <div className="mt-4 grid gap-3 md:grid-cols-2">
          {posts.map(p=><MediaReadinessInspector key={p.id} contentId={p.id}
            title={p.title} brandName={brandNames.get(p.brand_id)??"Brand"}
            mediaCount={(p.media_urls as unknown[]).length}/>)}
        </div> : <div className="mt-4 rounded-2xl border border-dashed border-white/10 p-7 text-center text-sm text-white/50">
          No recent posts with uploaded media in this workspace.
        </div>}
        <p className="mt-3 text-[11px] text-white/40">
          New publishing attempts are checked before provider dispatch. Confirmed broken files are blocked; unverified external files are labeled explicitly to avoid disrupting older content.
        </p>
      </section>
    </div>
  </main>;
}
