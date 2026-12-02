import Link from "next/link";
import AppIcon from "@/components/app-icon";
import CrmNav,{crmHref} from "../crm-nav";
import {convertWhatsAppConversationToLead,updateWhatsAppConversationState} from "../actions";
import {createClient} from "@/lib/supabase/server";
import {getActiveWorkspace,listMyWorkspacesAndBrands} from "@/lib/workspaces/workspace-service";
import {inboxHref,inboxPage,inboxState,inboxUuid,INBOX_STATES} from "@/lib/crm/inbox-navigation";
export const dynamic="force-dynamic";
const fields="id,brand_id,customer_wa_id,customer_display_name,state,last_message_at,assigned_to";
const pageSize=30;
type Conversation={id:string;brand_id:string;customer_wa_id:string;customer_display_name:string|null;state:string;last_message_at:string|null;assigned_to:string|null};
function dateLabel(value:string|null){return value?new Date(value).toLocaleString("en-UG",{timeZone:"Africa/Kampala",day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"}):"—"}
export default async function InboxPage({searchParams}:{searchParams:Promise<{brand?:string;state?:string;page?:string;conversation?:string;status?:string}>}){
 const p=await searchParams;
 const db=await createClient();const {data:auth,error:authError}=await db.auth.getClaims();
 if(authError||!auth?.claims?.sub)return <main className="p-4">Please sign in.</main>;
 const group=await getActiveWorkspace(await listMyWorkspacesAndBrands());
 const brands=group?.brands??[];
 const brand=p.brand?brands.find(b=>b.id===p.brand):brands[0];
 if(!brand)return <main className="ar-crm-compact"><h1>Inbox</h1><p>{p.brand?"Brand unavailable.":"Create a brand first."}</p><Link href="/dashboard/brands">Brands</Link></main>;
 const state=inboxState(p.state),page=inboxPage(p.page);
 let list=db.from("brandmind_whatsapp_conversations").select(fields,{count:"exact"}).eq("brand_id",brand.id);
 if(state!=="all")list=list.eq("state",state);
 const [result,connections]=await Promise.all([list.order("last_message_at",{ascending:false,nullsFirst:false}).order("id",{ascending:false}).range((page-1)*pageSize,page*pageSize-1),db.from("brandmind_whatsapp_connections").select("id",{count:"exact",head:true}).eq("brand_id",brand.id).eq("status","connected").not("verified_at","is",null)]);
 const rows=(result.data??[]) as Conversation[];
 let selected:Conversation|null=rows[0]??null;
 let selectionUnavailable=false;
 if(p.conversation){selected=null;if(inboxUuid(p.conversation)){const record=await db.from("brandmind_whatsapp_conversations").select(fields).eq("brand_id",brand.id).eq("id",p.conversation).maybeSingle();if(!record.error&&record.data)selected=record.data as Conversation;}selectionUnavailable=!selected;}
 const [messages,linked]=selected?await Promise.all([
 db.from("brandmind_whatsapp_messages").select("id,direction,media_type,body,provider_status,provider_timestamp,created_at").eq("brand_id",brand.id).eq("conversation_id",selected.id).order("created_at",{ascending:false}).order("id",{ascending:false}).limit(100),
 db.from("brandmind_whatsapp_conversation_leads").select("lead_id").eq("brand_id",brand.id).eq("conversation_id",selected.id).limit(50)
 ]):[{data:[],error:null},{data:[],error:null}];
 const leadIds=(linked.data??[]).map(x=>x.lead_id);
 const contacts=leadIds.length?await db.from("brandmind_crm_leads").select("id,contact_name,stage").eq("brand_id",brand.id).in("id",leadIds):{data:[],error:null};
 const connected=connections.error||connections.count===null?null:connections.count;
 const lastPage=result.count===null?null:Math.max(1,Math.ceil(result.count/pageSize));
 const href=(changes:{state?:typeof state;page?:number;conversation?:string})=>inboxHref({brand:brand.id,state,page,...changes});
 return <main className="ar-crm-compact ar-unified-inbox"><header className="ar-simple-header"><h1>Inbox</h1><div className="ar-header-actions"><Link href={"/dashboard/crm/whatsapp?brand="+encodeURIComponent(brand.id)}><AppIcon name="plus" size={15}/> Connect account</Link><Link href="/support"><AppIcon name="headset" size={15}/> Support</Link></div></header><CrmNav view="inbox" brandId={brand.id}/>
 <div className="ar-inbox-account-row"><nav aria-label="Choose brand">{brands.map(b=><Link key={b.id} aria-current={b.id===brand.id?"page":undefined} href={inboxHref({brand:b.id})}>{b.name}</Link>)}</nav><span className="ar-inbox-channel"><Link href={"/dashboard/crm/messenger?brand="+encodeURIComponent(brand.id)}>Messenger access</Link><Link href={"/dashboard/crm/instagram?brand="+encodeURIComponent(brand.id)}>Instagram access</Link><AppIcon name="message-circle" size={16}/> WhatsApp <small>{connected===null?"Unavailable":connected>0?connected+" verified":"Not connected"}</small></span></div>
 {p.status&&<p role="status" className="rounded-md border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700">{p.status==="lead_linked"?"Conversation linked to a CRM lead.":p.status==="state_updated"?"Conversation triage status updated.":p.status==="action_invalid"?"Check your input and try again.":"Could not update this conversation."}</p>}
 <div className="ar-inbox-layout"><section className="ar-inbox-sidebar"><div className="ar-inbox-panel-title"><h2>Conversations</h2><small>{result.count??"—"}</small></div><nav className="ar-inbox-filters" aria-label="Conversation status">{INBOX_STATES.map(s=><Link key={s} href={href({state:s,page:1})} aria-current={state===s?"page":undefined}>{s}</Link>)}</nav>
 {result.error?<p role="alert">Inbox unavailable.</p>:rows.length? <div className="ar-inbox-conversations">{rows.map(row=><Link className="ar-inbox-row" aria-current={selected?.id===row.id?"page":undefined} key={row.id} href={href({conversation:row.id})}><span className="ar-inbox-avatar"><AppIcon name="users" size={17}/></span><div><strong>{row.customer_display_name||"WhatsApp customer"}</strong><small>{row.customer_wa_id}</small><small>{dateLabel(row.last_message_at)}</small></div><small className="capitalize">{row.state}</small></Link>)}</div>:<p className="ar-inbox-empty">No conversations.{connected===0&&<Link href={"/dashboard/crm/whatsapp?brand="+encodeURIComponent(brand.id)}>Connect WhatsApp</Link>}</p>}
 {(page>1||(lastPage!==null&&page<lastPage))&&<nav className="ar-inbox-pagination" aria-label="Conversation pages">{page>1&&<Link href={href({page:page-1})}>Previous</Link>}<span>{page}{lastPage!==null?" / "+lastPage:""}</span>{lastPage!==null&&page<lastPage&&page<1000&&<Link href={href({page:page+1})}>Next</Link>}</nav>}</section>
 <section className="ar-inbox-conversation-panel"><div className="ar-inbox-panel-title"><h2>{selected?.customer_display_name??"Conversation"}</h2>{selected&&<small>{selected.customer_wa_id}</small>}</div>{selectionUnavailable?<p>Conversation unavailable.</p>:!selected?<p className="ar-inbox-empty">Select a conversation.</p>:messages.error?<p role="alert">Messages unavailable.</p>:!(messages.data??[]).length?<p className="ar-inbox-empty">No messages.</p>:<div className="ar-message-list">{[...(messages.data??[])].reverse().map(m=><article className="ar-message" data-direction={m.direction} key={m.id}><small>{m.direction==="inbound"?"Customer":"Business"} · {dateLabel(m.provider_timestamp??m.created_at)}</small><p>{m.body??m.media_type}</p></article>)}</div>}
 {selected&&<footer className="ar-inbox-thread-footer"><small>Read only{(messages.data??[]).length===100?" · latest 100 messages":""}</small><small>Replies unavailable</small></footer>}</section>
 <section className="ar-inbox-contact-panel"><div className="ar-inbox-panel-title"><h2>Contact</h2></div>{selected?<><strong>{selected.customer_display_name||"WhatsApp customer"}</strong><small>{selected.customer_wa_id}</small><span className="capitalize">{selected.state}</span><small>{selected.assigned_to===auth.claims.sub?"Assigned to me":selected.assigned_to?"Assigned to team":"Unassigned"}</small>
 {brand.status!=="archived"&&<form action={updateWhatsAppConversationState} className="mt-2 flex flex-wrap gap-1.5"><input type="hidden" name="brandId" value={brand.id}/><input type="hidden" name="conversationId" value={selected.id}/>{(["open","pending","resolved","archived"] as const).map(st=><button key={st} type="submit" name="state" value={st} className={"min-h-8 rounded border px-2.5 py-1 text-xs capitalize "+(selected.state===st?"border-blue-400 bg-blue-50 font-semibold text-blue-900":"border-slate-300 bg-white text-slate-700 hover:bg-slate-50")}>{st}</button>)}</form>}
 <h3>Linked leads</h3>{linked.error||contacts.error?<p>Links unavailable.</p>:contacts.data?.length?contacts.data.map(c=><Link key={c.id} href={"/dashboard/crm/contacts/"+encodeURIComponent(c.id)+"?brand="+encodeURIComponent(brand.id)}>{c.contact_name}<small>{c.stage}</small></Link>):<>
 <p>No linked leads.</p>
 {brand.status!=="archived"&&<form action={convertWhatsAppConversationToLead} className="mt-2 grid gap-2 rounded-md border border-slate-200 bg-slate-50 p-3">
  <input type="hidden" name="brandId" value={brand.id}/>
  <input type="hidden" name="conversationId" value={selected.id}/>
  <label className="grid gap-1 text-xs font-semibold text-slate-700">Contact name<input name="contactName" defaultValue={selected.customer_display_name||""} placeholder={"WhatsApp "+selected.customer_wa_id} maxLength={140} className="rounded border border-slate-300 bg-white px-2 py-1.5 text-xs font-normal text-slate-900"/></label>
  <label className="grid gap-1 text-xs font-semibold text-slate-700">CRM note<input name="notes" placeholder="Context from WhatsApp thread" maxLength={400} className="rounded border border-slate-300 bg-white px-2 py-1.5 text-xs font-normal text-slate-900"/></label>
  <button type="submit" className="inline-flex items-center justify-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white"><AppIcon name="user-round" size={13}/> Convert to CRM lead</button>
 </form>}
 </>}<Link href={crmHref("leads",brand.id)} className="inline-flex items-center gap-1.5"><AppIcon name="users" size={13}/> Lead pipeline</Link><Link href={crmHref("followups",brand.id)} className="inline-flex items-center gap-1.5"><AppIcon name="calendar-check" size={13}/> Follow-ups</Link></>:<p>Select a conversation.</p>}</section>
 </div></main>;
}
