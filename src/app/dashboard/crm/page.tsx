import WebsiteInquiries from "./website-inquiries";
import EmailDrafts from "./email-drafts";
import Followups from "./followups";
import CrmReports from "./reports";
import CrmNav,{crmHref,type CrmView} from "./crm-nav";
import AppIcon from "@/components/app-icon";
import Link from "next/link";
import {createClient} from "@/lib/supabase/server";
import {getActiveWorkspace,listMyWorkspacesAndBrands} from "@/lib/workspaces/workspace-service";
import {createCrmLead,quickScheduleLeadAction,updateCrmLeadStage} from "./actions";

export const dynamic="force-dynamic";
const stages=["new","contacted","qualified","proposal","won","lost"] as const;
type Lead={id:string;brand_id:string;contact_name:string;company:string|null;email:string|null;phone:string|null;source:string;stage:string;notes:string|null;outcome_type:string|null;outcome_value:number|null;outcome_currency:string|null;next_action:string|null;created_at:string};

export default async function CrmPage({searchParams}:{searchParams:Promise<{brand?:string;status?:string;view?:string;q?:string;websiteStatus?:string;newLead?:string;filter?:string}>}){
 const params=await searchParams;
 const client=await createClient();
 const {data:auth,error:authError}=await client.auth.getClaims();
 if(authError||!auth?.claims?.sub)return <main className="p-8 text-sm">Please sign in.</main>;
 const workspace=await getActiveWorkspace(await listMyWorkspacesAndBrands());
 const brands=workspace?.brands??[];
 const selected=params.brand?brands.find(b=>b.id===params.brand)??null:brands[0]??null;
 const view:CrmView=params.view==="leads"||params.view==="contacts"||params.view==="customers"||params.view==="followups"||params.view==="reports"||params.view==="email"||params.view==="website"?params.view:"overview";
 const leadFilter=params.filter==="needs_next_action"||params.filter==="has_outcome"?params.filter:"all";
 const query=(params.q??"").trim().slice(0,100);
 const {data,error}=selected?await client.from("brandmind_crm_leads")
   .select("id,brand_id,contact_name,company,email,phone,source,stage,notes,outcome_type,outcome_value,outcome_currency,next_action,created_at")
   .eq("brand_id",selected.id).order("created_at",{ascending:false}).limit(100):{data:[],error:null};
 const leads=(data??[]) as Lead[];
 const counts=selected?await Promise.all(stages.map(async stage=>{const result=await client.from("brandmind_crm_leads").select("id",{count:"exact",head:true}).eq("brand_id",selected.id).eq("stage",stage);return {stage,count:result.error?null:result.count};})):[];
 const count=(stage:string)=>counts.find(c=>c.stage===stage)?.count??null;
 const total=counts.length===6&&counts.every(c=>c.count!==null)?counts.reduce((sum,c)=>sum+(c.count??0),0):null;
 const active=total!==null&&count("won")!==null&&count("lost")!==null?total-(count("won")??0)-(count("lost")??0):null;
 const wonCount=count("won");
 const lostCount=count("lost");
 const winRate=wonCount!==null&&lostCount!==null&&wonCount+lostCount>0?Math.round((wonCount/(wonCount+lostCount))*100)+"%":"—";
 const recordedOutcomeTotal=leads.reduce((sum,l)=>sum+(typeof l.outcome_value==="number"&&Number.isFinite(l.outcome_value)?l.outcome_value:0),0);
 const missingNextActionCount=leads.filter(l=>l.stage!=="won"&&l.stage!=="lost"&&!l.next_action?.trim()).length;
 const filteredLeads=leadFilter==="needs_next_action"?leads.filter(l=>l.stage!=="won"&&l.stage!=="lost"&&!l.next_action?.trim()):leadFilter==="has_outcome"?leads.filter(l=>Boolean(l.outcome_type)||typeof l.outcome_value==="number"):leads;
 const isContactView=view==="customers"||view==="contacts";
 const searchResults=selected&&isContactView?await Promise.all((query?["contact_name","company","email","phone"]:[null]).map(async field=>{
   let request=client.from("brandmind_crm_leads").select("id,brand_id,contact_name,company,email,phone,source,stage,notes,created_at").eq("brand_id",selected.id);
   if(view==="customers")request=request.eq("stage","won");
   if(field)request=request.ilike(field,"%"+query.replace(/[\\%_]/g, character=>"\\"+character)+"%");
   return await request.order("created_at",{ascending:false}).order("id",{ascending:false}).limit(101);
 })):null;
 const contactError=searchResults?.some(r=>Boolean(r.error))??false;
 const matching=Array.from(new Map((searchResults??[]).flatMap(r=>(r.data??[]) as Lead[]).map(l=>[l.id,l])).values()).sort((a,b)=>b.created_at.localeCompare(a.created_at)||b.id.localeCompare(a.id));
 const contactRows=matching.slice(0,100);
 const contactTruncated=matching.length>100||(searchResults??[]).some(r=>(r.data?.length??0)>100);
 const statusText:{[key:string]:string}={
   task_created:"Follow-up added.",task_updated:"Follow-up updated.",task_invalid:"Check the task details.",task_failed:"Could not save the task.",created:"Lead added.",updated:"Lead stage updated.",duplicate:"Matching email or phone already exists in this brand. Check Allow duplicate to create anyway.",invalid:"Check the form. Enter a name and email or phone.",failed:"Could not save the lead. Try again."
 };
 return <main className="ar-crm-compact min-h-screen bg-[#f7f8fa] px-4 py-7 text-slate-900 sm:px-7">
   <div className="mx-auto max-w-6xl space-y-5">
     <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-5">
       <div>
         <h1 className="mt-2 text-2xl font-semibold tracking-tight">CRM</h1>
         </div>
       {selected&&selected.status!=="archived"?<Link className="ar-flow-primary" href={crmHref("leads",selected.id)+"&newLead=1#lead-add"}><AppIcon name="plus" size={18}/> New lead</Link>:<Link className="ar-support-link" href="/support"><AppIcon name="headset"/> Support</Link>}
     </header>
     <CrmNav view={view} brandId={selected?.id}/>
     {brands.length>1&&<nav aria-label="Choose CRM brand" className="flex flex-wrap gap-2">
       {brands.map(brand=><Link key={brand.id} href={crmHref(view,brand.id)}
         aria-current={selected?.id===brand.id?"page":undefined}
         className={"rounded-md border px-3 py-2 text-xs font-semibold "+(selected?.id===brand.id?"border-blue-300 bg-blue-50 text-blue-900":"border-slate-200 bg-white text-slate-700")}>{brand.name}</Link>)}
     </nav>}
     {!selected?<section className="rounded-md border border-slate-200 bg-white p-6"><h2 className="font-semibold">{params.brand?"Brand unavailable":"Create a brand first"}</h2><Link className="mt-2 inline-block text-sm text-blue-700" href="/dashboard/brands">Manage brands</Link></section>:<>
       {params.status&&statusText[params.status]&&<p role="status" className={"rounded-md border bg-white p-3 text-sm "+(params.status==="failed"||params.status==="invalid"?"border-amber-300 text-amber-900":"border-slate-200 text-slate-700")}>{statusText[params.status]}</p>}
       {view==="followups"&&<Followups brandId={selected.id} userId={auth.claims.sub} leads={leads} archived={selected.status==="archived"}/>}
       {view==="reports"&&<CrmReports brandId={selected.id}/>}
       {view==="email"&&<EmailDrafts brandId={selected.id}/>}
       {view==="website"&&<WebsiteInquiries brandId={selected.id} status={params.websiteStatus}/>}

       {view==="overview"&&<>
 <div className="ar-crm-metrics">{[{label:"Total leads",value:total,href:crmHref("leads",selected.id)},{label:"Open leads",value:active,href:crmHref("leads",selected.id)},{label:"Customers (Win rate "+winRate+")",value:count("won"),href:crmHref("customers",selected.id)},{label:"Needs next action",value:missingNextActionCount,href:crmHref("leads",selected.id)+"&filter=needs_next_action"},{label:"Recorded outcomes",value:recordedOutcomeTotal>0?recordedOutcomeTotal.toLocaleString():leads.filter(l=>Boolean(l.outcome_type)).length,href:crmHref("leads",selected.id)+"&filter=has_outcome"}].map(item=><Link key={item.label} href={item.href}><small>{item.label}</small><strong>{item.value??"—"}</strong></Link>)}</div>
 <section className="ar-flow-panel"><div className="ar-flow-section-head"><div><h2>Customer pipeline</h2><small>Current lead stages</small></div><Link href={crmHref("leads",selected.id)}>Open pipeline</Link></div><div className="ar-crm-stage-overview">{stages.map(stage=><Link key={stage} href={crmHref("leads",selected.id)}><small>{stage.charAt(0).toUpperCase()+stage.slice(1)}</small><strong>{count(stage)??"—"}</strong><div className="ar-crm-stage-bar"><span style={{width:total&&count(stage)!==null?Math.min(100,100*(count(stage)??0)/total)+"%":"0%"}}/></div></Link>)}</div></section>
 <div className="ar-flow-columns"><section className="ar-flow-panel"><div className="ar-flow-section-head"><h2>Open leads</h2><Link href={crmHref("leads",selected.id)}>All leads</Link></div>{error?<p role="alert">Unable to load leads.</p>:leads.filter(l=>l.stage!=="won"&&l.stage!=="lost").slice(0,5).map(l=><Link className="ar-flow-task" key={l.id} href={"/dashboard/crm/contacts/"+encodeURIComponent(l.id)+"?brand="+encodeURIComponent(selected.id)}><AppIcon name="user-round"/><div><strong>{l.contact_name}</strong><small>{l.company||l.source}</small></div><span className="capitalize">{l.stage}</span></Link>)}{!error&&!leads.some(l=>l.stage!=="won"&&l.stage!=="lost")&&<div className="ar-flow-empty"><AppIcon name="users" size={28}/><strong>No open leads</strong><p>Add an authorized contact to start your pipeline.</p>{selected.status!=="archived"&&<Link href={crmHref("leads",selected.id)+"&newLead=1#lead-add"}>Add a lead</Link>}</div>}</section>
 <section className="ar-flow-panel"><div className="ar-flow-section-head"><h2>Next actions</h2></div>{[{href:crmHref("followups",selected.id),title:"Follow-ups",description:"Review customer tasks",icon:"calendar-check"},{href:crmHref("inbox",selected.id),title:"Customer inbox",description:"Review connected conversations",icon:"message-circle"},{href:crmHref("website",selected.id),title:"Website inquiries",description:"Review incoming leads",icon:"globe"},{href:"/dashboard/community?brand="+encodeURIComponent(selected.id),title:"Community",description:"Review engagement and capture leads",icon:"users"},{href:"/dashboard/analytics?brand="+encodeURIComponent(selected.id),title:"Insights",description:"Review post and growth analytics",icon:"trending-up"},{href:"/dashboard/content-studio?brandId="+encodeURIComponent(selected.id),title:"Create post",description:"Publish campaign content",icon:"pencil"}].map(item=><Link className="ar-flow-task" key={item.title} href={item.href}><AppIcon name={item.icon}/><div><strong>{item.title}</strong><small>{item.description}</small></div></Link>)}<Link className="ar-flow-add" href={"/dashboard/crm/whatsapp?brand="+encodeURIComponent(selected.id)}><AppIcon name="message-circle" size={16}/> Connect WhatsApp</Link></section></div></>}
       {(view==="contacts"||view==="customers")&&<section><div className="ar-simple-header"><h2>{view==="customers"?"Customers":"Lead contacts"}</h2><form method="get" className="ar-crm-search"><input type="hidden" name="brand" value={selected.id}/><input type="hidden" name="view" value={view}/><input name="q" defaultValue={query} placeholder="Find contact" aria-label="Find contact"/><button className="inline-flex items-center gap-1.5"><AppIcon name="search" size={14}/> Search</button></form></div>{contactError?<p role="alert">Unable to load contacts.</p>:contactRows.length?<div className="ar-crm-contact-grid">{contactRows.map(l=><article className="ar-lead-card" key={l.id}><Link className="ar-crm-contact-link" href={"/dashboard/crm/contacts/"+encodeURIComponent(l.id)+"?brand="+encodeURIComponent(selected.id)}><strong>{l.contact_name}</strong></Link>{l.company&&<span>{l.company}</span>}{l.email&&<span>{l.email}</span>}{l.phone&&<span>{l.phone}</span>}<small className="capitalize">{l.stage} · {l.source}</small>{l.notes&&<details><summary>Notes</summary><p>{l.notes}</p></details>}</article>)}</div>:<p>No {view==="customers"?"customers":"contacts"} found.</p>}{!contactError&&contactTruncated&&<p className="text-xs">Showing the latest 100 matching records. Narrow your search to find more.</p>}</section>}
       {view==="leads"&&<><section className="ar-crm-pipeline" aria-label="Lead pipeline"><div className="ar-simple-header"><div><h2>Lead pipeline</h2><small>{filteredLeads.length} shown · {total??leads.length} total{total!==null&&total>100?" · latest 100 loaded":""}</small></div><div className="flex flex-wrap gap-1.5" role="group" aria-label="Pipeline filter">{([{key:"all",label:"All leads"},{key:"needs_next_action",label:`Needs next action (${missingNextActionCount})`},{key:"has_outcome",label:"Has outcome"}] as const).map(f=><Link key={f.key} href={crmHref("leads",selected.id)+(f.key==="all"?"":"&filter="+f.key)} className={"rounded-full border px-2.5 py-1 text-xs font-semibold "+(leadFilter===f.key?"border-[#6500D4] bg-violet-50 text-[#6500D4]":"border-slate-200 bg-white text-slate-700")}>{f.label}</Link>)}</div></div>{error?<p role="alert">Could not load leads. <Link href="/support">Contact support</Link></p>:<div className="ar-crm-columns">{stages.map(stage=>{const entries=filteredLeads.filter(lead=>lead.stage===stage);return <section className="ar-crm-column" key={stage}><h3>{stage.charAt(0).toUpperCase()+stage.slice(1)} <span>{leadFilter==="all"?(count(stage)??entries.length):entries.length}</span></h3>{entries.length?entries.map(lead=><article className="ar-lead-card" key={lead.id}><Link className="ar-crm-contact-link" href={"/dashboard/crm/contacts/"+encodeURIComponent(lead.id)+"?brand="+encodeURIComponent(selected.id)}><strong>{lead.contact_name}</strong></Link><small>{lead.company||lead.source}{lead.outcome_type?` · ${lead.outcome_type.replace("_"," ")}`:""}</small>{lead.email&&<span>{lead.email}</span>}{lead.phone&&<span>{lead.phone}</span>}{lead.next_action?<small>Next: {lead.next_action}</small>:lead.stage!=="won"&&lead.stage!=="lost"?<div className="flex flex-wrap gap-1 pt-1">{([{label:"Call 24h",title:`Call ${lead.contact_name}`,days:1},{label:"Proposal 3d",title:`Send proposal to ${lead.contact_name}`,days:3}] as const).map(opt=><form key={opt.label} action={quickScheduleLeadAction}><input type="hidden" name="brandId" value={selected.id}/><input type="hidden" name="leadId" value={lead.id}/><input type="hidden" name="title" value={opt.title.slice(0,160)}/><input type="hidden" name="daysAhead" value={opt.days}/><button type="submit" className="rounded border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-[#6500D4] hover:border-[#6500D4]">{opt.label}</button></form>)}</div>:null}{lead.notes&&<details><summary>Notes</summary><p>{lead.notes}</p></details>}<small>{new Date(lead.created_at).toLocaleDateString("en-UG")}</small><form action={updateCrmLeadStage}><input type="hidden" name="leadId" value={lead.id}/><input type="hidden" name="brandId" value={selected.id}/><select aria-label={"Stage for "+lead.contact_name} name="stage" defaultValue={lead.stage}>{stages.map(s=><option key={s} value={s}>{s.charAt(0).toUpperCase()+s.slice(1)}</option>)}</select><button type="submit" className="inline-flex items-center gap-1"><AppIcon name="save" size={13}/> Save</button></form></article>):<p className="ar-empty-column">No leads</p>}</section>})}</div>}</section>
       <details id="lead-add" className="ar-lead-add" open={params.newLead==="1"||params.status==="duplicate"||undefined}>
         <summary><AppIcon name="plus"/> Add lead</summary>
         <p className="mt-1 text-xs text-slate-500">Use authorized contacts only. Avoid sensitive notes.</p>
         <form action={createCrmLead} className="mt-4 grid gap-3 sm:grid-cols-2">
           <input type="hidden" name="brandId" value={selected.id}/>
           <label className="grid gap-1 text-xs font-semibold text-slate-700">Contact name *
             <input name="contactName" required minLength={2} maxLength={140} placeholder="Contact name" className="rounded-md border border-slate-300 px-3 py-2.5 text-sm font-normal text-slate-900"/>
           </label>
           <label className="grid gap-1 text-xs font-semibold text-slate-700">Business
             <input name="company" maxLength={140} placeholder="Business or organization" className="rounded-md border border-slate-300 px-3 py-2.5 text-sm font-normal text-slate-900"/>
           </label>
           <label className="grid gap-1 text-xs font-semibold text-slate-700">Email
             <input type="email" name="email" maxLength={254} placeholder="name@example.com" className="rounded-md border border-slate-300 px-3 py-2.5 text-sm font-normal text-slate-900"/>
           </label>
           <label className="grid gap-1 text-xs font-semibold text-slate-700">Phone
             <input name="phone" type="tel" maxLength={40} placeholder="Phone number" className="rounded-md border border-slate-300 px-3 py-2.5 text-sm font-normal text-slate-900"/>
           </label>
           <label className="grid gap-1 text-xs font-semibold text-slate-700">Source
             <select name="source" defaultValue="manual" className="rounded-md border border-slate-300 bg-white px-3 py-2.5 text-sm font-normal"><option value="manual">Manual</option><option value="website">Website</option><option value="social">Social media</option><option value="referral">Referral</option><option value="other">Other</option></select>
           </label>
           <label className="grid gap-1 text-xs font-semibold text-slate-700">Next action
             <input name="nextAction" maxLength={240} placeholder="Follow up or send proposal" className="rounded-md border border-slate-300 px-3 py-2.5 text-sm font-normal text-slate-900"/>
           </label>
           <label className="grid gap-1 text-xs font-semibold text-slate-700 sm:col-span-2">Notes
             <input name="notes" maxLength={3000} placeholder="Reason for inquiry" className="rounded-md border border-slate-300 px-3 py-2.5 text-sm font-normal text-slate-900"/>
           </label>
           <label className="flex items-center gap-2 text-xs text-slate-700 sm:col-span-2">
             <input type="checkbox" name="allowDuplicate" value="yes"/> Allow duplicate email or phone
           </label>
           <div className="sm:col-span-2"><button type="submit" className="inline-flex items-center gap-1.5 rounded-md bg-[#6500D4] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#5200AA]"><AppIcon name="plus" size={15}/> Add lead</button></div>
         </form>
       </details></>}
     </>}
   </div>
 </main>;
}
