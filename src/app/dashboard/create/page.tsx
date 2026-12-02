import Link from "next/link";
import {redirect} from "next/navigation";
import AppIcon from "@/components/app-icon";
import {createClient} from "@/lib/supabase/server";
import {loadProviderCapabilityMap} from "@/lib/social/provider-capabilities-server";
import {checkCreativeTrialAllowance} from "@/lib/billing/entitlements";
import {getActiveWorkspace,listMyWorkspacesAndBrands} from "@/lib/workspaces/workspace-service";
import {hubIdeas,POST_TEMPLATES,publicSourceUrl,type HubIdea} from "@/lib/content/create-hub";
import {createArstarIdea,updateArstarIdeaStatus} from "./actions";
import SocialDestinationSelector from "@/components/social-destination-selector";

type IdeaBankRow={id:string;brand_id:string;title:string;body:string|null;source:string;tags:string[];status:string;used_content_id:string|null;updated_at:string};

export default async function CreatePage({searchParams}:{searchParams:Promise<{tab?:string;view?:string;q?:string;group?:string;tag?:string;ideaStatus?:string}>}) {
 const p=await searchParams;
 const db=await createClient();const {data:auth,error}=await db.auth.getClaims();
 if(error||!auth?.claims?.sub)redirect("/login");
 const workspace=await getActiveWorkspace(await listMyWorkspacesAndBrands());
 const brands=(workspace?.brands??[]).filter(b=>b.status!=="archived");
 const ids=brands.map(b=>b.id),brandId=ids[0];
 const providerCapabilities=await loadProviderCapabilityMap();
 const creativeTrial = workspace?.id ? await checkCreativeTrialAllowance(workspace.id) : { allowed: false, remainingUses: 0, limit: 7 };
 const tab=p.tab==="templates"||p.tab==="feeds"?p.tab:"ideas",view=p.view==="board"?"board":"gallery",q=(p.q??"").slice(0,100).trim().toLowerCase(),group=(p.group??"").slice(0,120),tag=(p.tag??"").slice(0,80);
 const href=(params:Record<string,string>)=>`/dashboard/create?${new URLSearchParams({tab,view,...(q?{q}:{}),...(group?{group}:{}),...(tag?{tag}:{}),...params}).toString()}`;
 const composer=(params:Record<string,string>)=>`/dashboard/content-studio?${new URLSearchParams({...params,...(brandId?{brandId}:{})}).toString()}`;
 const [canvas,ideaBank]=tab==="ideas"?await Promise.all([
  workspace?db.from("planning_workspace_canvas_states").select("boards").eq("workspace_id",workspace.id).maybeSingle():db.from("planning_canvas_states").select("boards").eq("user_id",auth.claims.sub).maybeSingle(),
  ids.length?db.from("arstar_ideas").select("id,brand_id,title,body,source,tags,status,used_content_id,updated_at").in("brand_id",ids).neq("status","archived").order("updated_at",{ascending:false}).limit(120):Promise.resolve({data:[],error:null})
 ]):[null,null];
 const ideaRows=((ideaBank?.data??[]) as IdeaBankRow[]).filter(r=>(!q||[r.title,r.body??"",r.source,r.status,...(r.tags??[])].some(s=>s.toLowerCase().includes(q)))&&(!tag||(r.tags??[]).includes(tag)));
 const ideas=hubIdeas(canvas?.data?.boards),groups=Array.from(new Map(ideas.map(i=>[i.boardId,i.boardName])).entries()),tags=Array.from(new Set([...ideas.flatMap(i=>i.tags),...((ideaBank?.data??[]) as IdeaBankRow[]).flatMap(r=>r.tags??[])])).sort();
 const filtered=ideas.filter(i=>(!group||i.boardId===group)&&(!tag||i.tags.includes(tag))&&(!q||[i.title,i.body,i.boardName,i.status,...i.tags].some(s=>s.toLowerCase().includes(q))));
 const shown=filtered.slice(0,120);
 const feeds=tab==="feeds"&&ids.length?await db.from("brand_discovery_findings").select("id,brand_id,title,content,source_url,created_at").in("brand_id",ids).eq("finding_type","page").eq("review_status","approved").order("created_at",{ascending:false}).limit(60):null;
 const brandName=new Map(brands.map(b=>[b.id,b.name]));
 const rawAccounts=ids.length?await db.from("social_accounts").select("id,brand_id,platform,account_name,username,status").in("brand_id",ids).eq("status","connected").order("created_at",{ascending:false}):{data:[]};
 const accounts=(rawAccounts?.data??[]) as Array<{id:string;brand_id:string;platform:string;account_name:string|null;username:string|null;status:string}>;
 const createTabs=[{id:"ideas",icon:"sparkles"},{id:"templates",icon:"layout-grid"},{id:"feeds",icon:"globe"}];

 const card=(idea:HubIdea)=><article key={idea.boardId+":"+idea.id} className="ar-create-card"><div className="ar-create-card-meta"><span>{idea.boardName}</span><span>{idea.status}</span></div><h3>{idea.title}</h3><p>{idea.body||"No notes yet."}</p>{idea.tags.length>0&&<div className="ar-create-tags">{idea.tags.map((t,i)=><Link key={t+i} href={href({tag:t})}>{t}</Link>)}</div>}<div className="ar-create-card-actions">{idea.draftId?<Link href={"/dashboard/content-studio?contentId="+encodeURIComponent(idea.draftId)}>Open linked draft</Link>:brandId?<Link href={composer({boardId:idea.boardId,ideaId:idea.id})}>Use in new post</Link>:<Link href="/dashboard/brands?setup=1">Create a brand to post</Link>}<Link href="/ideation-studio">Edit in Plan Studio</Link></div></article>;

 const handleDestinationChange=(selectedIds:string[])=>{};

 return (
  <section className="ar-create-hub">
   <header className="ar-create-heading"><div><h1>Create Post</h1><p>Select your brand, choose publishing destinations, write content, add media, preview and publish.</p></div><div><Link className="ar-create-secondary inline-flex items-center gap-1.5" href="/ideation-studio"><AppIcon name="compass" size={14}/> Plan Studio</Link><Link className="ar-create-primary inline-flex items-center gap-1.5" href={brandId?"/dashboard/create":"/dashboard/brands?setup=1"}><AppIcon name="plus" size={14}/> {brandId?"Choose destinations":"Create brand"}</Link></div></header>

   {brandId && accounts.length > 0 ? (
    <SocialDestinationSelector brandId={brandId} accounts={accounts} onDestinationChange={handleDestinationChange} providerCapabilities={providerCapabilities} />
   ) : brandId && accounts.length === 0 ? (
    <section className="ar-connect-prompt"><p>No connected social accounts yet for <strong>{brands.find(b=>b.id===brandId)?.name}</strong>.</p><Link href={`/dashboard/social-accounts?brandId=${encodeURIComponent(brandId)}`} className="ar-create-primary inline-flex items-center gap-1.5"><AppIcon name="link" size={14}/> Connect social accounts</Link></section>
   ) : null}

   {!brandId ? (
    <section className="ar-brand-prompt"><p>Create a brand first to start publishing.</p><Link href="/dashboard/brands?setup=1" className="ar-create-primary inline-flex items-center gap-1.5"><AppIcon name="plus" size={14}/> Create brand</Link></section>
   ) : null}

   {brandId && (
    <section className="ar-create-import" aria-label="Import media from cloud and creative apps">
     <h2 className="ar-create-import-title">Import media</h2>
     <p className="ar-create-import-subtitle">
      Bring assets from connected cloud and creative tools into your post.
      {creativeTrial.allowed && <span className="ar-create-import-trial">({creativeTrial.remainingUses} of {creativeTrial.limit} trial imports remaining)</span>}
      {!creativeTrial.allowed && <span className="ar-create-import-trial ar-create-import-trial-exhausted">(Trial imports exhausted — upgrade to continue)</span>}
     </p>
     <div className="ar-create-import-grid">
      <a href={composer({importProvider:"drive"})} className={`ar-create-import-card ${!creativeTrial.allowed ? "ar-create-import-card-disabled" : ""}`} aria-disabled={!creativeTrial.allowed ? "true" : undefined}><AppIcon name="drive" size={18}/><span>Google Drive</span></a>
      <a href={composer({importProvider:"dropbox"})} className={`ar-create-import-card ${!creativeTrial.allowed ? "ar-create-import-card-disabled" : ""}`} aria-disabled={!creativeTrial.allowed ? "true" : undefined}><AppIcon name="dropbox" size={18}/><span>Dropbox</span></a>
      <a href={composer({importProvider:"onedrive"})} className={`ar-create-import-card ${!creativeTrial.allowed ? "ar-create-import-card-disabled" : ""}`} aria-disabled={!creativeTrial.allowed ? "true" : undefined}><AppIcon name="onedrive" size={18}/><span>OneDrive</span></a>
      <a href={composer({importProvider:"canva"})} className={`ar-create-import-card ${!creativeTrial.allowed ? "ar-create-import-card-disabled" : ""}`} aria-disabled={!creativeTrial.allowed ? "true" : undefined}><AppIcon name="canva" size={18}/><span>Canva</span></a>
      <a href={composer({importProvider:"adobe"})} className={`ar-create-import-card ${!creativeTrial.allowed ? "ar-create-import-card-disabled" : ""}`} aria-disabled={!creativeTrial.allowed ? "true" : undefined}><AppIcon name="adobe" size={18}/><span>Adobe Express</span></a>
     </div>
    </section>
   )}

   <nav className="ar-create-tabs" aria-label="Creation tools">{createTabs.map(({id:t,icon})=><Link key={t} href={href({tab:t,q:"",group:"",tag:""})} aria-current={t===tab?"page":undefined} className="inline-flex items-center gap-1.5"><AppIcon name={icon} size={14}/> {t[0].toUpperCase()+t.slice(1)}</Link>)}</nav>
   {tab==="ideas"?<>
    <div className="ar-create-toolbar"><form method="get"><input type="hidden" name="tab" value="ideas"/><input type="hidden" name="view" value={view}/><input name="q" aria-label="Search ideas" placeholder="Search ideas" defaultValue={p.q??""} maxLength={100}/><select name="group" defaultValue={group} aria-label="Board"><option value="">All boards</option>{groups.map(([id,name])=><option value={id} key={id}>{name}</option>)}</select><select name="tag" defaultValue={tag} aria-label="Tag"><option value="">All tags</option>{tags.map(t=><option value={t} key={t}>{t}</option>)}</select><button type="submit" className="inline-flex items-center gap-1.5"><AppIcon name="filter" size={13}/> Filter</button><Link href="/dashboard/create">Clear</Link></form><nav aria-label="Idea view"><Link href={href({view:"gallery"})} aria-current={view==="gallery"?"page":undefined} className="inline-flex items-center gap-1"><AppIcon name="layout-grid" size={13}/> Gallery</Link><Link href={href({view:"board"})} aria-current={view==="board"?"page":undefined} className="inline-flex items-center gap-1"><AppIcon name="layers" size={13}/> Board</Link></nav><Link className="ar-create-primary inline-flex items-center gap-1.5" href="/ideation-studio"><AppIcon name="plus" size={14}/> New idea</Link></div>
    {p.ideaStatus&&<p role="status" className="rounded-md border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700">{p.ideaStatus==="created"?"Idea saved to Brand Idea Bank.":p.ideaStatus==="updated"?"Idea status updated.":p.ideaStatus==="invalid"?"Enter an idea title (at least 2 characters).":"Could not update idea."}</p>}
    {brandId&&<details className="rounded-lg border border-slate-200 bg-white p-4"><summary className="cursor-pointer text-sm font-semibold text-slate-900">+ Quick-capture idea to Idea Bank</summary>
     <form action={createArstarIdea} className="mt-3 grid gap-3 sm:grid-cols-2">
      <label className="grid gap-1 text-xs font-semibold">Brand<select name="brandId" defaultValue={brandId} className="rounded border border-slate-300 px-3 py-2 text-sm font-normal">{brands.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
      <label className="grid gap-1 text-xs font-semibold">Tags (comma separated)<input name="tags" maxLength={140} placeholder="launch, behind-the-scenes" className="rounded border border-slate-300 px-3 py-2 text-sm font-normal"/></label>
      <label className="grid gap-1 text-xs font-semibold sm:col-span-2">Headline / angle *<input name="title" required minLength={2} maxLength={180} placeholder="What post angle or hook do you want to test?" className="rounded border border-slate-300 px-3 py-2 text-sm font-normal"/></label>
      <label className="grid gap-1 text-xs font-semibold sm:col-span-2">Notes or source excerpt<textarea name="body" rows={2} maxLength={4000} placeholder="Supporting details, proof points, or CTA…" className="rounded border border-slate-300 px-3 py-2 text-sm font-normal"/></label>
      <div className="sm:col-span-2"><button type="submit" className="ar-create-primary">Save idea</button></div>
     </form>
    </details>}
    {ideaRows.length>0&&<section aria-label="Brand Idea Bank" className="space-y-3"><p className="ar-create-count">{ideaRows.length} saved idea{ideaRows.length===1?"":"s"} in Brand Idea Bank</p><div className="ar-create-gallery">{ideaRows.map(idea=><article key={idea.id} className="ar-create-card"><div className="ar-create-card-meta"><span>{brandName.get(idea.brand_id)??"Brand"} · {idea.source}</span><span className="capitalize">{idea.status}</span></div><h3>{idea.title}</h3><p>{idea.body||"No notes yet."}</p>{idea.tags?.length>0&&<div className="ar-create-tags">{idea.tags.map((t,i)=><Link key={t+i} href={href({tag:t})}>{t}</Link>)}</div>}<div className="ar-create-card-actions">{idea.used_content_id?<Link href={"/dashboard/content-studio?contentId="+encodeURIComponent(idea.used_content_id)}>Open linked draft</Link>:<Link href={"/dashboard/content-studio?"+new URLSearchParams({brandId:idea.brand_id,arstarIdeaId:idea.id}).toString()}>Draft in Studio</Link>}<form action={updateArstarIdeaStatus} className="inline-flex gap-1"><input type="hidden" name="ideaId" value={idea.id}/><button type="submit" name="nextStatus" value={idea.status==="parked"?"open":"parked"} className="text-xs font-medium text-slate-600 underline">{idea.status==="parked"?"Reopen":"Park"}</button><button type="submit" name="nextStatus" value="archived" className="text-xs font-medium text-slate-500 underline">Archive</button></form></div></article>)}</div></section>}
    {canvas?.error?<p role="alert">Saved ideas are unavailable.</p>:!shown.length&&!ideaRows.length?<div className="ar-create-empty"><h2>{ideas.length?"No matching ideas":"No saved ideas yet"}</h2><p>{ideas.length?"Adjust your filters.":"Capture an idea above or in Plan Studio. Saved cloud ideas will appear here."}</p><Link href="/ideation-studio">Open Plan Studio</Link></div>:shown.length>0&&<><p className="ar-create-count">{filtered.length} matching ideas{filtered.length>120?" · first 120 shown":""} · saved cloud boards</p>{view==="gallery"?<div className="ar-create-gallery">{shown.map(card)}</div>:<div className="ar-create-board">{Array.from(new Set(shown.map(i=>i.status))).map(status=><section key={status} className="ar-create-column"><h2>{status} <small>{shown.filter(i=>i.status===status).length}</small></h2>{shown.filter(i=>i.status===status).map(card)}</section>)}</div>}</>}</>:tab==="templates"?<>
    <div className="ar-create-toolbar"><form method="get"><input type="hidden" name="tab" value="templates"/><input name="q" aria-label="Search templates" placeholder="Search templates" defaultValue={p.q??""} maxLength={100}/><button type="submit">Search</button><Link href="/dashboard/create?tab=templates">Clear</Link></form><span>Explore · Free starter templates</span></div>
    <div className="ar-create-gallery">{POST_TEMPLATES.filter(t=>!q||(t.name+" "+t.category+" "+t.body).toLowerCase().includes(q)).map(t=><article className="ar-create-card" key={t.id}><div className="ar-create-card-meta"><span>{t.category}</span></div><h3>{t.name}</h3><p>{t.body}</p><div className="ar-create-card-actions"><Link href={brandId?composer({templateId:t.id}):"/dashboard/brands?setup=1"}>{brandId?"Use template":"Create a brand to use template"}</Link></div></article>)}</div>
   </>:<>
    <div className="ar-create-toolbar"><span>Approved website sources · selected brand group</span><Link className="ar-create-primary" href="/dashboard/intelligence">Manage sources</Link></div>
    <p className="ar-create-count">Use reviewed website discoveries for inspiration. No continuous feed subscription or automatic posting is active.</p>
    {feeds?.error?<p role="alert">Approved sources are unavailable.</p>:feeds?.data?.length?<div className="ar-create-gallery">{feeds.data.map(f=>{const url=publicSourceUrl(f.source_url);return <article className="ar-create-card" key={f.id}><div className="ar-create-card-meta"><span>{brands.find(b=>b.id===f.brand_id)?.name??"Brand"}</span><span>Approved</span></div><h3>{f.title||"Website source"}</h3><p>{f.content}</p><div className="ar-create-card-actions">{url&&<a href={url} target="_blank" rel="noopener noreferrer">Read source</a>}<Link href={"/dashboard/content-studio?"+new URLSearchParams({brandId:f.brand_id,findingId:f.id})}>Create from source</Link></div></article>})}</div>:<div className="ar-create-empty"><h2>No approved sources yet</h2><p>Review website findings in Brand Intelligence to bring them into your creation workflow.</p><Link href="/dashboard/intelligence">Explore Brand Intelligence</Link></div>}</>}
  </section>
 );
}
