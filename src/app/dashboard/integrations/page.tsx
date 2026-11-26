import AppIcon from "@/components/app-icon";
import Link from "next/link";
import {drivePickerConfig} from "@/lib/integrations/drive-picker-config";
import {dropboxPickerConfig} from "@/lib/integrations/dropbox-picker-config";
import {oneDrivePickerConfig} from "@/lib/integrations/onedrive-config";
import {CLOUD_PROVIDERS} from "@/lib/integrations/cloud-providers";
import {listMyWorkspacesAndBrands,getActiveWorkspace} from "@/lib/workspaces/workspace-service";
export default async function IntegrationsPage({searchParams}:{searchParams:Promise<{brandId?:string}>}){
 const params=await searchParams;
 const workspaces=await listMyWorkspacesAndBrands();
 const brands=workspaces.flatMap(w=>w.brands).filter(b=>b.status!=="archived");
 const active=await getActiveWorkspace(workspaces);
 const selected=params.brandId?brands.find(b=>b.id===params.brandId):active?.brands.find(b=>b.status!=="archived");
 const selectedWorkspace=workspaces.find(w=>w.brands.some(b=>b.id===selected?.id));
 const driveReady=Boolean(drivePickerConfig(selectedWorkspace?.id));
 const dropboxReady=Boolean(dropboxPickerConfig(selectedWorkspace?.id));
 const oneDriveReady=Boolean(oneDrivePickerConfig(selectedWorkspace?.id));
 const suffix=selected?"?brandId="+encodeURIComponent(selected.id):"";
 return <div className="ar-workspace-directory"><header className="ar-directory-heading"><h1>Integrations</h1><Link href="/dashboard/tools">All tools</Link></header>
 <section className="ar-directory-group" aria-labelledby="connected-tools"><h2 id="connected-tools">Channels &amp; intelligence</h2><div className="ar-directory-grid"><Link href={"/dashboard/social-accounts"+suffix} className="ar-tool-tile"><strong>Social accounts</strong></Link><Link href="/dashboard/agents" className="ar-tool-tile"><strong>External AI &amp; agents</strong></Link></div></section>
 <section className="ar-directory-group" aria-labelledby="cloud-import-tools"><h2 id="cloud-import-tools">Cloud &amp; creative imports</h2><p className="mb-2 text-xs">Manual uploads are free. Direct selection is optional; see each provider’s status.</p>
 <form method="get" className="my-3 flex flex-wrap items-center gap-2"><label htmlFor="import-brand">Brand</label><select id="import-brand" name="brandId" required defaultValue={selected?.id??""} className="rounded border px-3 py-2"><option value="">Choose brand</option>{brands.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select><button className="rounded bg-[#0F52BA] px-3 py-2 text-sm text-white">Select</button></form>
 {!selected&&<p role="status">Select a brand to import files. <Link href="/dashboard/brands">Manage brands</Link></p>}
 <div className="ar-integration-grid">{CLOUD_PROVIDERS.map(s=><article className="ar-integration-card" key={s.name}><span aria-hidden="true" className="ar-integration-mark"><AppIcon name="layout-grid"/></span><h2>{s.name}</h2><small>{s.formats} · {(s.key==="drive"&&driveReady)||(s.key==="dropbox"&&dropboxReady)||(s.key==="onedrive"&&oneDriveReady)?"Selected-file pilot":"Manual import"}</small><details className="text-xs"><summary className="cursor-pointer">Import instructions</summary><p className="mt-1">{s.method}</p></details><a href={s.url} target="_blank" rel="noopener noreferrer">Open provider</a>{selected&&<div className="flex flex-wrap gap-2"><Link href={"/dashboard/design-studio"+suffix}>Edit design</Link><Link href={"/dashboard/content-studio"+suffix}>Create post</Link></div>}</article>)}</div></section></div>;
}
