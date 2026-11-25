import Link from "next/link";
import {createClient} from "@/lib/supabase/server";
import {getActiveWorkspace,listMyWorkspacesAndBrands} from "@/lib/workspaces/workspace-service";
import {createCrmLead,updateCrmLeadStage} from "./actions";

export const dynamic="force-dynamic";
const stages=["new","contacted","qualified","proposal","won","lost"] as const;
type Lead={id:string;brand_id:string;contact_name:string;company:string|null;email:string|null;phone:string|null;source:string;stage:string;notes:string|null;created_at:string};

export default async function CrmPage({searchParams}:{searchParams:Promise<{brand?:string;status?:string}>}){
 const params=await searchParams;
 const client=await createClient();
 const {data:auth,error:authError}=await client.auth.getClaims();
 if(authError||!auth?.claims?.sub)return <main className="p-8 text-sm">Please sign in.</main>;
 const workspace=await getActiveWorkspace(await listMyWorkspacesAndBrands());
 const brands=workspace?.brands??[];
 const selected=brands.find(b=>b.id===params.brand)??brands[0]??null;
 const {data,error}=selected?await client.from("brandmind_crm_leads")
   .select("id,brand_id,contact_name,company,email,phone,source,stage,notes,created_at")
   .eq("brand_id",selected.id).order("created_at",{ascending:false}).limit(100):{data:[],error:null};
 const leads=(data??[]) as Lead[];
 const statusText:{[key:string]:string}={
   created:"Lead added.",updated:"Lead stage updated.",invalid:"Check the form. Enter a name and email or phone.",failed:"Could not save the lead. Try again."
 };
 return <main className="ar-crm-compact min-h-screen bg-[#f7f8fa] px-4 py-7 text-slate-900 sm:px-7">
   <div className="mx-auto max-w-6xl space-y-5">
     <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-5">
       <div><Link href="/dashboard" className="text-xs font-medium text-blue-700">← Home</Link>
         <h1 className="mt-2 text-2xl font-semibold tracking-tight">Leads</h1>
         <p className="mt-1 text-sm text-slate-600">Keep customer inquiries and opportunities organized by brand.</p></div>
       <span className="rounded-md border border-slate-200 bg-white px-3 py-2 text-xs text-slate-600">Manual CRM · No automatic messages</span>
     </header>
     {brands.length>1&&<nav aria-label="Choose CRM brand" className="flex flex-wrap gap-2">
       {brands.map(brand=><Link key={brand.id} href={"/dashboard/crm?brand="+encodeURIComponent(brand.id)}
         aria-current={selected?.id===brand.id?"page":undefined}
         className={"rounded-md border px-3 py-2 text-xs font-semibold "+(selected?.id===brand.id?"border-blue-300 bg-blue-50 text-blue-900":"border-slate-200 bg-white text-slate-700")}>{brand.name}</Link>)}
     </nav>}
     {!selected?<section className="rounded-md border border-slate-200 bg-white p-6"><h2 className="font-semibold">Create a brand first</h2><Link className="mt-2 inline-block text-sm text-blue-700" href="/dashboard/brands">Manage brands</Link></section>:<>
       {params.status&&statusText[params.status]&&<p role="status" className={"rounded-md border bg-white p-3 text-sm "+(params.status==="failed"||params.status==="invalid"?"border-amber-300 text-amber-900":"border-slate-200 text-slate-700")}>{statusText[params.status]}</p>}
       <section className="rounded-md border border-slate-200 bg-white p-5">
         <h2 className="font-semibold">Add a lead</h2>
         <p className="mt-1 text-xs text-slate-500">Enter contacts you are authorized to manage. Don't add sensitive personal information to notes.</p>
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
           <label className="grid gap-1 text-xs font-semibold text-slate-700">Notes
             <input name="notes" maxLength={3000} placeholder="Reason for inquiry" className="rounded-md border border-slate-300 px-3 py-2.5 text-sm font-normal text-slate-900"/>
           </label>
           <div className="sm:col-span-2"><button type="submit" className="rounded-md bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800">Add lead</button></div>
         </form>
       </section>
       <section className="rounded-md border border-slate-200 bg-white p-5">
         <div className="flex items-center justify-between"><h2 className="font-semibold">Lead pipeline</h2><span className="text-xs text-slate-500">Latest {leads.length} leads</span></div>
         {error&&<p role="alert" className="mt-3 text-sm text-red-700">Your brand's leads could not be loaded.</p>}
         {leads.length===0&&!error?<p className="mt-4 text-sm text-slate-600">No leads yet. Add your first inquiry above.</p>:
         <div className="mt-3 overflow-x-auto"><table className="w-full text-left text-sm">
           <thead><tr className="border-b border-slate-200 text-xs text-slate-500"><th className="px-2 py-3">Contact</th><th className="px-2 py-3">Source</th><th className="px-2 py-3">Added</th><th className="px-2 py-3">Stage</th></tr></thead>
           <tbody>{leads.map(lead=><tr key={lead.id} className="border-b border-slate-100 align-top">
             <td className="px-2 py-3"><strong>{lead.contact_name}</strong><p className="text-xs text-slate-500">{lead.company||lead.email||lead.phone||"No business listed"}</p>{lead.notes&&<p className="mt-1 max-w-sm text-xs text-slate-500">{lead.notes}</p>}</td>
             <td className="px-2 py-3 capitalize">{lead.source}</td>
             <td className="px-2 py-3 text-xs text-slate-500">{new Date(lead.created_at).toLocaleDateString("en-UG")}</td>
             <td className="px-2 py-3"><form action={updateCrmLeadStage} className="flex items-center gap-2">
               <input type="hidden" name="leadId" value={lead.id}/><input type="hidden" name="brandId" value={selected.id}/>
               <select aria-label={"Stage for "+lead.contact_name} name="stage" defaultValue={lead.stage} className="rounded-md border border-slate-300 bg-white p-2 text-xs">
                 {stages.map(stage=><option key={stage} value={stage}>{stage[0].toUpperCase()+stage.slice(1)}</option>)}
               </select><button type="submit" className="rounded-md border border-slate-300 px-2.5 py-2 text-xs font-semibold">Save</button></form></td>
           </tr>)}</tbody>
         </table></div>}
       </section>
     </>}
   </div>
 </main>;
}
