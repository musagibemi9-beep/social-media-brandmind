import AppIcon from "@/components/app-icon";
import MediaSourceIcon from "@/components/media-source-icon";
import SocialPlatformIcon from "@/components/social-platform-icon";
import {createClient} from "@/lib/supabase/server";
import {PROFILE_CHANNELS,PROFILE_TOOLS,profileGoals} from "@/lib/workspaces/experience-profile";
import Link from "next/link";
import {drivePickerConfig} from "@/lib/integrations/drive-picker-config";
import {dropboxPickerConfig} from "@/lib/integrations/dropbox-picker-config";
import {oneDrivePickerConfig} from "@/lib/integrations/onedrive-config";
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
 const cloud=[
 {key:"drive",name:"Drive",ready:Boolean(drivePickerConfig(selectedWorkspace?.id))},
 {key:"dropbox",name:"Dropbox",ready:Boolean(dropboxPickerConfig(selectedWorkspace?.id))},
 {key:"onedrive",name:"OneDrive",ready:Boolean(oneDrivePickerConfig(selectedWorkspace?.id))}
 ];
 const {data:connected,error:connectionError}=selected?await db.from("social_accounts").select("platform,metadata").eq("brand_id",selected.id).eq("status","connected"):{data:[],error:null};
 const recorded=new Set((connected??[]).filter(a=>!((a.metadata??{}) as Record<string,unknown>).brandmindArchived).map(a=>a.platform.toLowerCase()));
 const accountsHref=selected?"/dashboard/brands/"+encodeURIComponent(selected.id)+"/social-accounts":"/dashboard/brands?setup=1";
 const suffix=selected?"?brandId="+encodeURIComponent(selected.id):"";
 return <main className="ar-workspace-directory ar-integrations-v2"><header className="ar-directory-heading"><h1>Integrations</h1><Link href="/dashboard/tools" title="All tools" aria-label="All tools"><AppIcon name="layout-grid"/></Link></header>
 <form method="get" className="ar-integrations-brand"><label htmlFor="import-brand">Brand</label><select id="import-brand" name="brandId" required defaultValue={selected?.id??""}><option value="">Choose brand</option>{brands.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select><button className="ar-media-provider-button" type="submit">Select</button></form>
 <section className="ar-directory-group"><h2>Cloud storage</h2><div className="ar-icon-tile-grid">{cloud.map(provider=>provider.ready&&selected?<Link key={provider.key} className="ar-icon-tile" href={"/dashboard/content-studio"+suffix+"&importProvider="+provider.key} aria-label={"Connect "+provider.name+" and import a file in ARSTARCOM"} title={"Connect "+provider.name+" and import"}><MediaSourceIcon name={provider.key} size={32}/><strong>{provider.name}</strong><small>Connect</small></Link>:<button key={provider.key} type="button" className="ar-icon-tile" disabled title={provider.name+" connection is not configured"}><MediaSourceIcon name={provider.key} size={32}/><strong>{provider.name}</strong><small>Setup required</small></button>)}</div></section>
 <section className="ar-directory-group"><h2>Channels</h2><div className="ar-icon-tile-grid">{(priority.length?priority:["Facebook","Instagram","LinkedIn","YouTube","Bluesky","TikTok","Threads","X"]).map(p=><Link key={p} className="ar-icon-tile" href={accountsHref} title={"Manage "+p+" accounts"}><SocialPlatformIcon platform={p.toLowerCase()} size={26}/><strong>{p}</strong><small>{connectionError?"Unavailable":recorded.has(p.toLowerCase())?"Connected":"Connect"}</small></Link>)}</div></section>
 <section className="ar-directory-group"><h2>Tools</h2><div className="ar-icon-tile-grid">
 <Link className="ar-icon-tile" href="/dashboard/agents"><AppIcon name="bot" size={28}/><strong>AI</strong><small>Connect</small></Link>
 <Link className="ar-icon-tile" href="/dashboard/settings?view=developer"><AppIcon name="terminal" size={28}/><strong>API &amp; MCP</strong><small>Manage</small></Link>
 {(existingTools.some(t=>t==="management"||t==="specific")||preferredGoals.includes("connect"))&&<Link className="ar-icon-tile" href="/dashboard/social-history"><AppIcon name="calendar-check" size={28}/><strong>History</strong><small>Import</small></Link>}
 </div></section>
 </main>;
}
