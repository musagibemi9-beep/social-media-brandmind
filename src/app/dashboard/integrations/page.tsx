import AppIcon from "@/components/app-icon";
import MediaSourceIcon from "@/components/media-source-icon";
import {CLOUD_PROVIDERS} from "@/lib/integrations/cloud-providers";
import Link from "next/link";
import {drivePickerConfig} from "@/lib/integrations/drive-picker-config";
import {dropboxPickerConfig} from "@/lib/integrations/dropbox-picker-config";
import {oneDrivePickerConfig} from "@/lib/integrations/onedrive-config";
import {listMyWorkspacesAndBrands,getActiveWorkspace} from "@/lib/workspaces/workspace-service";
export default async function IntegrationsPage({searchParams}:{searchParams:Promise<{brandId?:string}>}){
 const params=await searchParams;
 const workspaces=await listMyWorkspacesAndBrands();
 const brands=workspaces.flatMap(w=>w.brands).filter(b=>b.status!=="archived");
 const active=await getActiveWorkspace(workspaces);
 const selected=params.brandId?brands.find(b=>b.id===params.brandId):active?.brands.find(b=>b.status!=="archived");
 const selectedWorkspace=workspaces.find(w=>w.brands.some(b=>b.id===selected?.id));
 const ready:Record<string,boolean>={drive:Boolean(drivePickerConfig(selectedWorkspace?.id)),dropbox:Boolean(dropboxPickerConfig(selectedWorkspace?.id)),onedrive:Boolean(oneDrivePickerConfig(selectedWorkspace?.id))};
 const accountsHref=selected?"/dashboard/brands/"+encodeURIComponent(selected.id)+"/social-accounts":"/dashboard/brands?setup=1";
 const suffix=selected?"?brandId="+encodeURIComponent(selected.id):"";
 return <main className="ar-workspace-directory ar-integrations-v2 ar-integrations-icons"><header className="ar-directory-heading"><div><h1>Integrations</h1><p>Connect your accounts to import files, media and creative assets.</p></div><Link href="/dashboard/tools" title="All tools" aria-label="All tools"><AppIcon name="layout-grid"/></Link></header>
 <nav className="ar-integration-shortcuts" aria-label="Connection shortcuts"><Link href={accountsHref}><AppIcon name="users" size={15}/>Social accounts</Link><Link href="/dashboard/agents"><AppIcon name="bot" size={15}/>External AI &amp; agents</Link></nav>
 <section className="ar-integration-icon-section"><div className="ar-integration-section-head"><h2>Cloud &amp; creative imports</h2><form method="get" className="ar-integrations-brand"><label htmlFor="import-brand" className="sr-only">Brand</label><select id="import-brand" name="brandId" required defaultValue={selected?.id??""}><option value="">Choose brand</option>{brands.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select><button className="ar-media-provider-button" type="submit" aria-label="Select brand" title="Select brand">Select</button></form></div>
 <div className="ar-provider-icon-grid">{CLOUD_PROVIDERS.map(provider=>{const available=Boolean(ready[provider.key]&&selected);const label=available?"Connect "+provider.name:provider.name+" — "+(["drive","dropbox","onedrive"].includes(provider.key)?"setup required":"direct integration not available");return available?<Link key={provider.key} className="ar-provider-icon" href={"/dashboard/content-studio"+suffix+"&importProvider="+provider.key} aria-label={label} title={label}><MediaSourceIcon name={provider.key} size={32}/><strong className="ar-provider-name">{provider.name}</strong><small className="ar-provider-status">Open import</small></Link>:<span key={provider.key} className="ar-provider-icon ar-provider-unavailable" tabIndex={0} role="img" aria-label={label} title={label}><MediaSourceIcon name={provider.key} size={32}/><strong className="ar-provider-name">{provider.name}</strong><small className="ar-provider-status">{["drive","dropbox","onedrive"].includes(provider.key)?selected?"Setup required":"Choose a brand":"Not available"}</small><span className="ar-provider-lock" aria-hidden="true"><svg width="11" height="11" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5"><rect x="3.5" y="7" width="9" height="7" rx="1.5"/><path d="M5 7V4a3 3 0 0 1 6 0v3"/></svg></span></span>})}</div>
 <p className="ar-integration-legend"><span aria-hidden="true">🔒</span> Import availability does not mean an account has already been authorized.</p></section>
 <section className="ar-integration-icon-section"><h2>More integrations</h2><div className="ar-more-integrations">{[{name:"Social accounts",href:accountsHref,icon:"users"},{name:"External AI & agents",href:"/dashboard/agents",icon:"bot"},{name:"Integration settings",href:"/dashboard/settings?view=developer",icon:"terminal"}].map(item=><Link key={item.name} href={item.href}><span><AppIcon name={item.icon} size={20}/></span><strong>{item.name}</strong></Link>)}</div></section>
 </main>;
}
