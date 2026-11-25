import AppIcon from "@/components/app-icon";
import Link from "next/link";
import {drivePickerConfig} from "@/lib/integrations/drive-picker-config";
import {listMyWorkspacesAndBrands,getActiveWorkspace} from "@/lib/workspaces/workspace-service";
const providers=[
 {title:"Canva",formats:"PNG, JPG, SVG, PDF",exportHref:"https://www.canva.com/"},
 {title:"Google Drive",formats:"Images, videos, SVG or PDF",exportHref:"https://drive.google.com/"},
 {title:"Adobe Express",formats:"PNG, JPG, SVG, PDF",exportHref:"https://express.adobe.com/"},
 {title:"Dropbox",formats:"Images, videos, SVG or PDF",exportHref:"https://www.dropbox.com/"},
 {title:"OneDrive",formats:"Images, videos, SVG or PDF",exportHref:"https://onedrive.live.com/"},
] as const;
export default async function IntegrationsPage({searchParams}:{searchParams:Promise<{brandId?:string}>}){
 const params=await searchParams;
 const workspaces=await listMyWorkspacesAndBrands();
 const brands=workspaces.flatMap(w=>w.brands).filter(b=>b.status!=="archived");
 const active=await getActiveWorkspace(workspaces);
 const selected=params.brandId?brands.find(b=>b.id===params.brandId):active?.brands.find(b=>b.status!=="archived");
 const selectedWorkspace=workspaces.find(w=>w.brands.some(b=>b.id===selected?.id));
 const driveReady=Boolean(drivePickerConfig(selectedWorkspace?.id));
 const suffix=selected?"?brandId="+encodeURIComponent(selected.id):"";
 return <div className="ar-workspace-directory"><header className="ar-directory-heading"><h1>Integrations</h1><Link href="/dashboard/tools">All tools</Link></header>
 <div className="ar-integration-grid">
 <article className="ar-integration-card"><span aria-hidden="true" className="ar-integration-mark"><AppIcon name="users"/></span><h2>Social accounts</h2><Link href={"/dashboard/social-accounts"+suffix}>Manage</Link></article>
 <article className="ar-integration-card"><span aria-hidden="true" className="ar-integration-mark"><AppIcon name="bot"/></span><h2>External AI</h2><Link href="/dashboard/agents">Connect</Link></article>
 </div>
 <section className="mt-5"><h2 className="text-lg font-semibold">Import from your tools</h2><p className="mt-1 text-sm">Manual uploads remain free. Direct cloud file selection is an optional added-value feature; provider availability is shown below.</p>
 <form method="get" className="my-3 flex flex-wrap items-center gap-2"><label htmlFor="import-brand">Brand</label><select id="import-brand" name="brandId" required defaultValue={selected?.id??""} className="rounded border px-3 py-2"><option value="">Choose brand</option>{brands.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select><button className="rounded bg-[#0F52BA] px-3 py-2 text-sm text-white">Select</button></form>
 {!selected&&<p role="status">Select a brand to import files. <Link href="/dashboard/brands">Manage brands</Link></p>}
 <div className="ar-integration-grid">{providers.map(s=><article className="ar-integration-card" key={s.title}><span aria-hidden="true" className="ar-integration-mark"><AppIcon name="layout-grid"/></span><h2>{s.title}</h2><small>{s.formats} · {s.title==="Google Drive"&&driveReady?"Selected-file pilot":"Manual import"}</small>{s.title==="Google Drive"&&<p className="text-xs">{driveReady?"Open an editor and select a file directly from Drive.":"Direct selection requires approved pilot configuration."}</p>}<a href={s.exportHref} target="_blank" rel="noopener noreferrer">Open provider</a>{selected&&<div className="flex flex-wrap gap-2"><Link href={"/dashboard/design-studio"+suffix}>Edit design</Link><Link href={"/dashboard/content-studio"+suffix}>Create post</Link></div>}</article>)}</div></section></div>;
}
