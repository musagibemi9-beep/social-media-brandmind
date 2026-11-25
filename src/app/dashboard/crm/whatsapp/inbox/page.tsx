import CrmNav from "../../crm-nav";
import Link from "next/link";
import {createClient} from "@/lib/supabase/server";
import {getActiveWorkspace,listMyWorkspacesAndBrands} from "@/lib/workspaces/workspace-service";

export const dynamic="force-dynamic";
type InboxConversation={id:string;brand_id:string;customer_wa_id:string;customer_display_name:string|null;
 state:string;last_message_at:string|null;assigned_to:string|null};
export default async function WhatsAppInboxPage({searchParams}:{searchParams:Promise<{brand?:string;conversation?:string}>}){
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
 const requestedConversation=(await searchParams).conversation;
 const selected=requestedConversation?rows.find(row=>row.id===requestedConversation)??null:rows[0]??null;
 const messages=brand&&selected?await db.from("brandmind_whatsapp_messages").select("id,direction,media_type,body,provider_status,provider_timestamp,created_at").eq("brand_id",brand.id).eq("conversation_id",selected.id).order("created_at",{ascending:false}).order("id",{ascending:false}).limit(100):{data:[],error:null};
 return <main className="ar-crm-compact min-h-screen bg-[#f7f8fa] px-4 py-7 text-slate-900 sm:px-7">
  <div className="mx-auto max-w-5xl space-y-5">
   <header className="border-b border-slate-200 pb-4">
    <Link href={"/dashboard/crm/whatsapp"+(brand?"?brand="+encodeURIComponent(brand.id):"")}
     className="text-xs font-semibold text-blue-700">Connect WhatsApp</Link>
    <h1 className="mt-2 text-2xl font-semibold">WhatsApp Business inbox</h1>
    <p className="mt-2 text-xs text-slate-700">Read only</p>
   </header><CrmNav view="inbox" brandId={brand?.id}/>
   {!brand?<p className="rounded-md border border-slate-200 bg-white p-5">Create a brand to prepare its inbox.</p>:<>
     <section className="rounded-md border border-slate-200 bg-white p-5">
      <h2 className="font-semibold">Brand: {brand.name}</h2>
      {brands.length>1&&<nav aria-label="Choose brand inbox" className="mt-3 flex flex-wrap gap-2">{brands.map(item=>
       <Link key={item.id} href={"/dashboard/crm/whatsapp/inbox?brand="+encodeURIComponent(item.id)}
        className={"rounded-md border px-3 py-2 text-xs "+(item.id===brand.id?"border-blue-300 bg-blue-50":"border-slate-300 bg-white")}>{item.name}</Link>
      )}</nav>}
      
     </section>
     <section className="rounded-md border border-slate-200 bg-white p-5">
      <h2 className="font-semibold">Customer conversations</h2>
      {error?<p role="status" className="mt-3 rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
       Inbox unavailable.
      </p>:rows.length===0?<p className="mt-3 text-sm text-slate-700">
       No conversations.
      </p>:<div className="mt-4 divide-y divide-slate-200">{rows.map(row=>
       <Link key={row.id} href={"/dashboard/crm/whatsapp/inbox?brand="+encodeURIComponent(brand.id)+"&conversation="+encodeURIComponent(row.id)} aria-current={selected?.id===row.id?"page":undefined} className="ar-inbox-conversation flex flex-wrap items-center justify-between gap-3 py-3">
        <div><h3 className="text-sm font-semibold">{row.customer_display_name||"WhatsApp customer"}</h3>
         <p className="mt-1 text-xs text-slate-700">{row.customer_wa_id}</p></div>
        <div className="text-right"><span className="text-xs font-semibold text-slate-800">{row.state}</span>
         <p className="mt-1 text-xs text-slate-600">{row.last_message_at?new Date(row.last_message_at).toLocaleDateString("en-UG"):"No messages"}</p></div>
       </Link>
      )}</div>}
      <div className="ar-inbox-thread"><h3>{selected?.customer_display_name??"Conversation"}</h3>{requestedConversation&&!selected?<p>Conversation unavailable.</p>:!selected?<p>Select a conversation.</p>:messages.error?<p role="alert">Messages unavailable.</p>:!(messages.data??[]).length?<p>No messages.</p>:<div className="ar-message-list">{[...(messages.data??[])].reverse().map(m=><article className="ar-message" data-direction={m.direction} key={m.id}><small>{m.direction==="inbound"?"Customer":"Business"} · {new Date(m.provider_timestamp??m.created_at).toLocaleString("en-UG",{timeZone:"Africa/Kampala"})}</small><p>{m.body??m.media_type}</p></article>)}</div>}<small>Read only · replies unavailable</small></div>
     </section>
    </>}
  </div>
 </main>;
}
