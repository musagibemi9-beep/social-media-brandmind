import Link from "next/link";
import {notFound} from "next/navigation";
import {getBrandBrainOverview} from "@/lib/brand/brand-brain-service";
import {getVerifiedBrandPerformance} from "@/lib/brand/brand-performance-context";
import {listMyWorkspacesAndBrands} from "@/lib/workspaces/workspace-service";
import {createClient} from "@/lib/supabase/server";
import AppIcon from "@/components/app-icon";
export default async function BrandOverview({params}:{params:Promise<{brandId:string}>}){
 const {brandId}=await params;
 const workspaces=await listMyWorkspacesAndBrands();
 if(!workspaces.some(w=>w.brands.some(b=>b.id===brandId&&b.status!=="archived")))notFound();
 const db=await createClient();
 const [overview,performance,accounts,knowledge]=await Promise.all([
  getBrandBrainOverview(brandId),getVerifiedBrandPerformance(brandId),
  db.from("social_accounts").select("id,metadata").eq("brand_id",brandId).eq("status","connected"),
  db.from("brand_knowledge").select("id",{count:"exact",head:true}).eq("brand_id",brandId).eq("review_status","approved")
 ]);
 const {brand,identity,completeness}=overview,base="/dashboard/brands/"+encodeURIComponent(brandId);
 const channels=accounts.error?null:(accounts.data??[]).filter(a=>(a.metadata as Record<string,unknown>|null)?.brandmindArchived!==true).length;
 const metrics=performance.providerSnapshots?.metrics;
 return <main className="bm-brand-detail-page ar-brand-organized"><header className="ar-directory-heading"><div><h1>{brand.name}</h1>{brand.website_url&&<p className="ar-brand-muted">{brand.website_url}</p>}</div><Link href={base+"/profile"} className="ar-brand-icon-link" title="Edit profile" aria-label="Edit profile"><AppIcon name="pencil" size={18}/></Link></header>
 <section className="ar-home-section"><div className="ar-home-section-heading"><h2>Brand overview</h2></div><div className="ar-home-metrics">{[{name:"Profile",value:completeness.profile+"%",href:base+"/profile",icon:"user-round"},{name:"Identity",value:completeness.identity+"%",href:base+"/identity",icon:"palette"},{name:"Connected channels",value:channels??"—",href:base+"/social-accounts",icon:"users"},{name:"Approved knowledge",value:knowledge.error?"—":knowledge.count??"—",href:base+"/knowledge",icon:"book-open"}].map(item=><Link className="ar-home-card" key={item.name} href={item.href}><AppIcon name={item.icon} size={19}/><small>{item.name}</small><strong className="ar-home-number">{item.value}</strong></Link>)}</div></section>
 <section className="ar-home-section"><div className="ar-home-section-heading"><h2>Performance</h2><small>30-day provider snapshot window</small><Link href={"/dashboard/analytics?brand="+encodeURIComponent(brandId)+"&period=30"}>Insights</Link></div><div className="ar-home-metrics">{[{name:"Reach",key:"reach"},{name:"Impressions",key:"impressions"},{name:"Likes",key:"likes"},{name:"Comments",key:"comments"}].map(item=><div className="ar-home-card" key={item.key}><small>{item.name}</small><strong className="ar-home-number">{metrics?.[item.key]?.value?.toLocaleString()??"—"}</strong><small>{metrics?.[item.key]?.measuredPosts??0} measured posts</small></div>)}</div><small className="ar-brand-muted">Latest available snapshots, not period gains. Imported posts: {performance.importedPosts?.totalRecords??"—"}. Sources remain separate.</small></section>
 <div className="ar-home-drafts"><section className="ar-home-section"><div className="ar-home-section-heading"><h2>Brand profile</h2><Link href={base+"/profile"}>Edit</Link></div><dl className="ar-brand-facts">{[{label:"Mission",value:brand.mission},{label:"Vision",value:brand.vision},{label:"Audience",value:brand.audience},{label:"Positioning",value:brand.positioning},{label:"Tone",value:brand.tone_of_voice}].map(item=><div key={item.label}><dt>{item.label}</dt><dd>{item.value||"Not set"}</dd></div>)}</dl></section>
 <section className="ar-home-section"><div className="ar-home-section-heading"><h2>Brand identity</h2><Link href={base+"/identity"}>Edit</Link></div><div className="ar-home-card"><div className="ar-brand-colors">{[identity?.primary_color,identity?.secondary_color,identity?.accent_color,identity?.background_color,identity?.text_color].filter((color):color is string=>typeof color==="string"&&/^#[0-9a-f]{6}$/i.test(color)).map((color,i)=><span key={i} title={color} aria-label={color} style={{backgroundColor:color}}/>)}</div><dl className="ar-brand-facts"><div><dt>Heading</dt><dd>{identity?.heading_font??"Not set"}</dd></div><div><dt>Body</dt><dd>{identity?.body_font??"Not set"}</dd></div><div><dt>Visual style</dt><dd>{identity?.visual_style??"Not set"}</dd></div></dl></div></section></div>
 <section className="ar-home-section"><div className="ar-home-section-heading"><h2>Brand intelligence</h2><Link href={base+"/knowledge"}>Approved knowledge</Link></div><div className="ar-home-tools">{[{name:"Website",href:base+"/intelligence",icon:"globe"},{name:"Knowledge",href:base+"/knowledge",icon:"book-open"},{name:"AI review",href:base+"/brain-setup",icon:"brain"},{name:"Publishing health",href:base+"/brand-status",icon:"shield"}].map(item=><Link className="ar-home-card" key={item.name} href={item.href}><AppIcon name={item.icon} size={20}/><strong>{item.name}</strong></Link>)}</div></section>
 </main>;
}
