import {createClient} from "@/lib/supabase/server";
import {localDay} from "@/lib/crm/followup-date";
import {createCrmFollowup,updateCrmFollowup} from "./actions";
import AppIcon from "@/components/app-icon";
import Link from "next/link";
import {crmHref} from "./crm-nav";
type Task={id:string;lead_id:string;title:string;due_on:string;assigned_to:string;status:string};
type Lead={id:string;contact_name:string;stage:string};
export default async function Followups({brandId,userId,leads,archived}:{brandId:string;userId:string;leads:Lead[];archived:boolean}){
 const db=await createClient();
 const {data,error}=await db.from("brandmind_crm_followups").select("id,lead_id,title,due_on,assigned_to,status").eq("brand_id",brandId).order("due_on",{ascending:true}).order("id",{ascending:true}).limit(200);
 const tasks=(data??[]) as Task[];
 const names=new Map(leads.map(l=>[l.id,l.contact_name]));
 const missing=[...new Set(tasks.filter(t=>!names.has(t.lead_id)).map(t=>t.lead_id))];
 if(missing.length){const extra=await db.from("brandmind_crm_leads").select("id,contact_name").eq("brand_id",brandId).in("id",missing);for(const lead of extra.data??[])names.set(lead.id,lead.contact_name);}
 const today=localDay();
 const groups=[{label:"Overdue",rows:tasks.filter(t=>t.status==="open"&&t.due_on<today)},{label:"Today",rows:tasks.filter(t=>t.status==="open"&&t.due_on===today)},{label:"Upcoming",rows:tasks.filter(t=>t.status==="open"&&t.due_on>today)},{label:"Completed",rows:tasks.filter(t=>t.status==="done")}];
 return <section className="ar-followups"><div className="ar-simple-header"><h2>Follow-ups</h2><small>Latest task list</small></div>{error?<p role="alert">Follow-ups unavailable. <Link href="/support">Contact support</Link></p>:<>
 {!archived&&<details className="ar-lead-add"><summary><AppIcon name="plus"/> Add follow-up</summary>{leads.length?<form action={createCrmFollowup} className="ar-followup-form"><input type="hidden" name="brandId" value={brandId}/><label>Lead<select name="leadId" required defaultValue=""><option value="" disabled>Select lead</option>{leads.map(l=><option key={l.id} value={l.id}>{l.contact_name}</option>)}</select></label><label>Task<input name="title" required maxLength={160} placeholder="Follow up on inquiry"/></label><label>Due date<input type="date" name="dueOn" required defaultValue={today}/></label><button type="submit">Add</button></form>:<Link href={crmHref("leads",brandId)}>Add a lead first</Link>}</details>}
 <div className="ar-followup-grid">{groups.map(g=><div className="ar-followup-column" key={g.label}><h3>{g.label} <span>{g.rows.length}</span></h3>{g.rows.length?g.rows.map(t=><article className="ar-lead-card" key={t.id}><strong>{t.title}</strong><Link className="ar-crm-contact-link" href={"/dashboard/crm/contacts/"+encodeURIComponent(t.lead_id)+"?brand="+encodeURIComponent(brandId)}>{names.get(t.lead_id)??"Open contact"}</Link><small>{t.due_on} · {t.assigned_to===userId?"Assigned to me":"Team task"}</small>{!archived&&t.assigned_to===userId&&<form action={updateCrmFollowup}><input type="hidden" name="brandId" value={brandId}/><input type="hidden" name="taskId" value={t.id}/><input type="hidden" name="next" value={t.status==="done"?"open":"done"}/><button type="submit">{t.status==="done"?"Reopen":"Complete"}</button></form>}</article>):<p className="ar-empty-column">No tasks</p>}</div>)}</div>{tasks.length===200&&<small>Showing up to 200 tasks.</small>}</>}</section>
}
