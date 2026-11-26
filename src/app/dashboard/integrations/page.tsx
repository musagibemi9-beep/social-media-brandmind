import AppIcon from "@/components/app-icon";
import {createClient} from "@/lib/supabase/server";
import {PROFILE_CHANNELS,PROFILE_TOOLS,profileGoals} from "@/lib/workspaces/experience-profile";
import Link from "next/link";
import {drivePickerConfig} from "@/lib/integrations/drive-picker-config";
import {dropboxPickerConfig} from "@/lib/integrations/dropbox-picker-config";
import {oneDrivePickerConfig} from "@/lib/integrations/onedrive-config";
import {CLOUD_PROVIDERS} from "@/lib/integrations/cloud-providers";
import {listMyWorkspacesAndBrands,getActiveWorkspace} from "@/lib/workspaces/workspace-service";
export default async function IntegrationsPage({searchParams}:{searchParams:Promise<{brandId?:string}>}){
 const params=await searchParams;
 const db=await createClient();const {data:auth}=await db.auth.getUser();
 const prefs=auth.user?.user_metadata??{};
 const priority=PROFILE_CHANNELS.filter(p=>Array.isArray(prefs.arstar_profile_channels)&&prefs.arstar_profile_channels.includes(p));
 const existingTools=PROFILE_TOOLS.filter(t=>Array.isArray(prefs.arstar_profile_tools)&&prefs.arstar_profile_tools.includes(t.key)).map(t=>t.key);
 const preferredGoals=profileGoals(prefs.arstar_profile_goals);
 const workspaces=await listMyWorkspacesAndBrands();
 const brands=workspaces.flatMap(w=>w.brands).filter(b=>b.status!=="archived");
 const active=await getActiveWorkspace(workspaces);
 const selected=params.brandId?brands.find(b=>b.id===params.brandId):active?.brands.find(b=>b.status!=="archived");
 const selectedWorkspace=workspaces.find(w=>w.brands.some(b=>b.id===selected?.id));
 const driveReady=Boolean(drivePickerConfig(selectedWorkspace?.id));
 const dropboxReady=Boolean(dropboxPickerConfig(selectedWorkspace?.id));
 const oneDriveReady=Boolean(oneDrivePickerConfig(selectedWorkspace?.id));
 const {data:connected,error:connectionError}=selected?await db.from("social_accounts").select("platform,metadata").eq("brand_id",selected.id).eq("status","connected"):{data:[],error:null};
 const recorded=new Set((connected??[]).filter(a=>!((a.metadata??{}) as Record<string,unknown>).brandmindArchived).map(a=>a.platform.toLowerCase()));
 const suffix=selected?"?brandId="+encodeURIComponent(selected.id):"";
 return <div className="ar-workspace-directory"><header className="ar-directory-heading"><h1>Integrations</h1><Link href="/dashboard/tools">All tools</Link></header>
 {priority.length>0&&<section className="ar-directory-group" aria-label="Preferred platforms"><div className="flex items-center justify-between gap-2"><h2>Priority platforms</h2><Link className="text-xs" href="/dashboard/onboarding?step=channels">Edit</Link></div><div className="ar-directory-grid">{priority.map(p=><Link key={p} href={selected?"/dashboard/brands/"+encodeURIComponent(selected.id)+"/social-accounts":"/dashboard/brands?setup=1"} className="ar-tool-tile"><strong>{p}</strong><small className="block px-2 pb-2 text-[11px]">{!selected?"Select a brand":connectionError?"Status unavailable":recorded.has(p.toLowerCase())?"Recorded connection":"Review support & connect"}</small></Link>)}</div></section>}
 {existingTools.some(t=>t==="meta"||t==="ai"||t==="management"||t==="specific")&&<section className="ar-directory-group"><h2>Bring your existing workflow</h2><div className="ar-directory-grid">{existingTools.includes("meta")&&<Link className="ar-tool-tile" href={selected?"/dashboard/brands/"+encodeURIComponent(selected.id)+"/social-accounts":"/dashboard/social-accounts"}><strong>Meta account connections</strong><small className="block p-2 text-xs">Review Facebook and Instagram authorization.</small></Link>}{existingTools.includes("ai")&&<Link className="ar-tool-tile" href="/dashboard/agents"><strong>Connect your AI assistant</strong><small className="block p-2 text-xs">Use existing authorized connection options.</small></Link>}{existingTools.some(t=>t==="management"||t==="specific")&&<Link className="ar-tool-tile" href="/dashboard/social-history"><strong>Import supported social history</strong><small className="block p-2 text-xs">Review available post imports, not third-party draft migration.</small></Link>}</div></section>}
 {preferredGoals.includes("connect")&&<section className="ar-directory-group"><h2>Developer connections</h2><div className="ar-directory-grid"><Link className="ar-tool-tile" href="/dashboard/settings?view=developer"><strong>API &amp; MCP setup</strong></Link><Link className="ar-tool-tile" href="/dashboard/agents"><strong>Authorized AI assistants</strong></Link></div></section>}
 <section className="ar-directory-group" aria-labelledby="connected-tools"><h2 id="connected-tools">Channels &amp; intelligence</h2><div className="ar-directory-grid"><Link href={"/dashboard/social-accounts"+suffix} className="ar-tool-tile"><strong>Social accounts</strong></Link><Link href="/dashboard/agents" className="ar-tool-tile"><strong>External AI &amp; agents</strong></Link></div></section>
 <section className="ar-directory-group" aria-labelledby="cloud-import-tools"><h2 id="cloud-import-tools">Cloud &amp; creative imports</h2><p className="mb-2 text-xs">Manual uploads are free. Direct selection is optional; see each provider’s status.</p>
 <form method="get" className="my-3 flex flex-wrap items-center gap-2"><label htmlFor="import-brand">Brand</label><select id="import-brand" name="brandId" required defaultValue={selected?.id??""} className="rounded border px-3 py-2"><option value="">Choose brand</option>{brands.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select><button className="rounded bg-[#0F52BA] px-3 py-2 text-sm text-white">Select</button></form>
 {!selected&&<p role="status">Select a brand to import files. <Link href="/dashboard/brands">Manage brands</Link></p>}
 <div className="ar-integration-grid">{CLOUD_PROVIDERS.map(s=><article className="ar-integration-card" key={s.name}><span aria-hidden="true" className="ar-integration-mark"><AppIcon name="layout-grid"/></span><h2>{s.name}</h2><small>{s.formats} · {(s.key==="drive"&&driveReady)||(s.key==="dropbox"&&dropboxReady)||(s.key==="onedrive"&&oneDriveReady)?"Selected-file pilot":"Manual import"}</small><details className="text-xs"><summary className="cursor-pointer">Import instructions</summary><p className="mt-1">{s.method}</p></details><a href={s.url} target="_blank" rel="noopener noreferrer">Open provider</a>{selected&&<div className="flex flex-wrap gap-2"><Link href={"/dashboard/design-studio"+suffix}>Edit design</Link><Link href={"/dashboard/content-studio"+suffix}>Create post</Link></div>}</article>)}</div></section></div>;
}
