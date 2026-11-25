import Link from "next/link";
import {createClient} from "@/lib/supabase/server";
import {crmHref} from "./crm-nav";
export default async function EmailDrafts({brandId}:{brandId:string}){
 const db=await createClient();const {data:auth,error:authError}=await db.auth.getClaims();
 if(authError||!auth?.claims?.sub)return <p>Sign in required.</p>;
 const {data,error}=await db.from("brandmind_crm_email_drafts").select("id,lead_id,subject,updated_at").eq("brand_id",brandId).eq("created_by",auth.claims.sub).order("updated_at",{ascending:false}).limit(100);
 return <section><div className="ar-simple-header"><h2>Email drafts</h2><Link href={crmHref("contacts",brandId)}>Choose contact</Link></div>{error?<p>Drafts unavailable.</p>:!data?.length?<p>No drafts</p>:<div className="ar-crm-contact-grid">{data.map(d=><Link key={d.id} className="ar-lead-card" href={"/dashboard/crm/contacts/"+encodeURIComponent(d.lead_id)+"?brand="+encodeURIComponent(brandId)}><strong>{d.subject}</strong><small>{new Date(d.updated_at).toLocaleDateString("en-UG")}</small></Link>)}</div>}<small>Private drafts · download from contact profile · no sending</small></section>
}
