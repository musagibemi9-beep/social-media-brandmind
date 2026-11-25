import Link from "next/link";
import {createClient} from "@/lib/supabase/server";
import {createAdminClient} from "@/lib/supabase/admin";
import {crmBrandScope} from "@/lib/crm/brand-scope";
import {reviewWebsiteInquiry} from "./website-actions";
import WebsiteKeyControls from "./website-key-controls";
export default async function WebsiteInquiries({brandId,status}:{brandId:string;status?:string}){
 const db=await createClient();
 const {data,error}=await db.from("brandmind_crm_website_inquiries").select("id,contact_name,email,company,message,state,created_at,lead_id").eq("brand_id",brandId).order("created_at",{ascending:false}).limit(100);
 const scope=await crmBrandScope(brandId,true);
 let keyActive:boolean|null=null;
 if(scope){const r=await createAdminClient().from("brandmind_crm_website_keys").select("revoked_at").eq("brand_id",brandId).maybeSingle();keyActive=r.error?null:!!r.data&&!r.data.revoked_at;}
 const labels:Record<string,string>={accepted:"Lead added.",linked:"Linked to existing lead.",dismissed:"Inquiry dismissed.",review_required:"Multiple matching contacts. Review manually.",opted_out:"Contact opted out. Review manually.",failed:"Unable to save.",unavailable:"Inquiry unavailable.",invalid:"Check selection."};
 const rows=data??[];
 return <section className="ar-website-inquiries"><div className="ar-simple-header"><h2>Website inquiries</h2><Link href="/support">Support</Link></div>
 {status&&labels[status]&&<p role="status">{labels[status]}</p>}
 {scope&&<details className="ar-lead-add"><summary>Connect website</summary>{keyActive===null?<p>Connection unavailable.</p>:<><p>{keyActive?"Key issued":"No key"}</p><WebsiteKeyControls key={brandId} brandId={brandId} initialActive={keyActive}/><details><summary>Developer setup</summary><p>POST /api/crm/website/intake from your server. Use the server key as a Bearer token; do not expose it to visitors. Include submissionId (unique UUID), name, email, optional company, message and consent:true only after explicit permission to respond. Retry with the same submission ID.</p><Link href="/support">Support</Link></details></>}</details>}
 {error?<p role="alert">Inquiries unavailable.</p>:<div className="ar-website-grid">{(["new","accepted","dismissed"] as const).map(state=><div key={state} className="ar-followup-column"><h3>{state==="new"?"Review":state==="accepted"?"Accepted":"Dismissed"} <span>{rows.filter(r=>r.state===state).length}</span></h3>{rows.filter(r=>r.state===state).map(r=><article className="ar-lead-card" key={r.id}><strong>{r.contact_name}</strong><small>{r.email}</small>{r.company&&<small>{r.company}</small>}<details><summary>Inquiry</summary><p className="whitespace-pre-wrap">{r.message}</p></details><small>{new Date(r.created_at).toLocaleDateString("en-UG")}</small>{r.lead_id&&<Link href={"/dashboard/crm/contacts/"+encodeURIComponent(r.lead_id)+"?brand="+encodeURIComponent(brandId)}>View contact</Link>}{scope&&state==="new"&&<form action={reviewWebsiteInquiry}><input type="hidden" name="brandId" value={brandId}/><input type="hidden" name="inquiryId" value={r.id}/><button name="decision" value="accept">Accept</button><button name="decision" value="dismiss">Dismiss</button></form>}</article>)}{!rows.some(r=>r.state===state)&&<p className="ar-empty-column">No inquiries</p>}</div>)}</div>}{rows.length===100&&<small>Latest 100 inquiries</small>}</section>
}
