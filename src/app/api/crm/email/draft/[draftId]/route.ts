import {crmBrandScope} from "@/lib/crm/brand-scope";
import {inboxUuid} from "@/lib/crm/inbox-navigation";
import {buildEmailDraft} from "@/lib/crm/email-eml";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const fail=()=>new Response("Draft unavailable.",{status:404,headers:{"Cache-Control":"private, no-store"}});
export async function GET(request:Request,{params}:{params:Promise<{draftId:string}>}){
 try{
 const {draftId}=await params;if(!inboxUuid(draftId))return fail();
 const scope=await crmBrandScope(new URL(request.url).searchParams.get("brand"));
 if(!scope)return fail();
 const {data:draft,error}=await scope.db.from("brandmind_crm_email_drafts").select("id,lead_id,subject,body").eq("brand_id",scope.brand.id).eq("created_by",scope.userId).eq("id",draftId).maybeSingle();
 if(error||!draft)return fail();
 const [lead,blocked]=await Promise.all([scope.db.from("brandmind_crm_leads").select("email").eq("brand_id",scope.brand.id).eq("id",draft.lead_id).maybeSingle(),scope.db.from("brandmind_crm_contact_events").select("id",{count:"exact",head:true}).eq("brand_id",scope.brand.id).eq("lead_id",draft.lead_id).eq("kind","opt_out")]);
 if(lead.error||!lead.data?.email||blocked.error||blocked.count!==0)return fail();
 return new Response(buildEmailDraft(lead.data.email,draft.subject,draft.body),{headers:{"Content-Type":"message/rfc822","Content-Disposition":"attachment; filename=\"customer-draft.eml\"","Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});
 }catch{return fail()}
}
