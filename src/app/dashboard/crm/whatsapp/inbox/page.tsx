import Link from "next/link";
import {createClient} from "@/lib/supabase/server";
import {getActiveWorkspace,listMyWorkspacesAndBrands} from "@/lib/workspaces/workspace-service";

export const dynamic="force-dynamic";
type InboxConversation={id:string;brand_id:string;customer_wa_id:string;customer_display_name:string|null;
 state:string;last_message_at:string|null;assigned_to:string|null};
export default async function WhatsAppInboxPage({searchParams}:{searchParams:Promise<{brand?:string}>}){
 const db=await createClient();
 const {data:auth,error:authError}=await db.auth.getClaims();
 if(authError||!auth?.claims?.sub)return <main className="p-6 text-slate-900">Sign in to see the WhatsApp inbox.</main>;
 const workspace=await getActiveWorkspace(await listMyWorkspacesAndBrands());
 const brands=workspace?.brands??[];
 const requested=(await searchParams).brand;
 // Explicit IDs outside the active workspace must never fall back to another brand.
 const brand=requested?brands.find(item=>item.id===requested)??null:brands[0]??null;
 if(requested&&!brand)return <main className="p-6 text-slate-900">Brand access denied.</main>;
 const {data,error}=brand?await db.from("brandmind_whatsapp_conversations")
  .select("id,brand_id,customer_wa_id,customer_display_name,state,last_message_at,assigned_to")
  .eq("brand_id",brand.id).order("last_message_at",{ascending:false,nullsFirst:false})
  .limit(50):{data:[],error:null};
 const rows=(data??[]) as InboxConversation[];
 return <main className="min-h-screen bg-[#f7f8fa] px-4 py-7 text-slate-900 sm:px-7">
  <div className="mx-auto max-w-5xl space-y-5">
   <header className="border-b border-slate-200 pb-4">
    <Link href={"/dashboard/crm/whatsapp"+(brand?"?brand="+encodeURIComponent(brand.id):"")}
     className="text-xs font-semibold text-blue-700">← WhatsApp setup</Link>
    <h1 className="mt-2 text-2xl font-semibold">WhatsApp Business inbox</h1>
    <p className="mt-2 text-sm text-slate-700">Read-only development workspace. Messages, assignments and outbound replies will be available only after onboarding and permissions are verified.</p>
   </header>
   {!brand?<p className="rounded-md border border-slate-200 bg-white p-5">Create a brand to prepare its inbox.</p>:<>
     <section className="rounded-md border border-slate-200 bg-white p-5">
      <h2 className="font-semibold">Brand: {brand.name}</h2>
      {brands.length>1&&<nav aria-label="Choose brand inbox" className="mt-3 flex flex-wrap gap-2">{brands.map(item=>
       <Link key={item.id} href={"/dashboard/crm/whatsapp/inbox?brand="+encodeURIComponent(item.id)}
        className={"rounded-md border px-3 py-2 text-xs "+(item.id===brand.id?"border-blue-300 bg-blue-50":"border-slate-300 bg-white")}>{item.name}</Link>
      )}</nav>}
      <p className="mt-3 text-xs text-slate-600">The inbox is scoped to this brand. It cannot show conversations from another business.</p>
     </section>
     <section className="rounded-md border border-slate-200 bg-white p-5">
      <h2 className="font-semibold">Customer conversations</h2>
      {error?<p role="status" className="mt-3 rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
       Inbox storage is not provisioned in this environment. This is expected until the full WhatsApp module is tested and released.
      </p>:rows.length===0?<p className="mt-3 text-sm text-slate-700">
       No conversations are available for this brand. WhatsApp accounts and message receipt are not enabled yet.
      </p>:<div className="mt-4 divide-y divide-slate-200">{rows.map(row=>
       <article key={row.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
        <div><h3 className="text-sm font-semibold">{row.customer_display_name||"WhatsApp customer"}</h3>
         <p className="mt-1 text-xs text-slate-700">{row.customer_wa_id}</p></div>
        <div className="text-right"><span className="text-xs font-semibold text-slate-800">{row.state}</span>
         <p className="mt-1 text-xs text-slate-600">{row.last_message_at?new Date(row.last_message_at).toLocaleDateString("en-UG"):"No messages"}</p></div>
       </article>
      )}</div>}
      <p className="mt-4 text-xs text-slate-600">Outbound replies, customer-message processing and CRM assignment remain disabled pending completed onboarding, privacy controls and end-to-end tests.</p>
     </section>
    </>}
  </div>
 </main>;
}
