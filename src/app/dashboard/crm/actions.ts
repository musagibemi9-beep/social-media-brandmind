"use server";

import { validFollowupDate } from "@/lib/crm/followup-date";
import { validateLeadOutcome } from "@/lib/crm/outcome-validation";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getActiveWorkspace,listMyWorkspacesAndBrands } from "@/lib/workspaces/workspace-service";

const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{12}$/i;
const STAGES=new Set(["new","contacted","qualified","proposal","won","lost"]);
const SOURCES=new Set(["manual","website","social","referral","other"]);

async function authorizedBrand(raw:FormDataEntryValue|null) {
  const brandId=typeof raw==="string"?raw:"";
  if(!UUID.test(brandId))throw new Error("Select a valid brand.");
  const client=await createClient();
  const {data,error}=await client.auth.getClaims();
  if(error||!data?.claims?.sub)throw new Error("Sign in required.");
  const workspace=await getActiveWorkspace(await listMyWorkspacesAndBrands());
  if(!workspace?.brands.some(b=>b.id===brandId&&b.status!=="archived"))throw new Error("This brand is not part of the selected workspace.");
  return {client,userId:data.claims.sub,brandId};
}
function textField(data:FormData,key:string,max:number){
  const value=data.get(key);
  return typeof value==="string"?value.trim().slice(0,max):"";
}
function back(brandId:string,status:string):never{
  redirect("/dashboard/crm?view=leads&brand="+encodeURIComponent(brandId)+"&status="+encodeURIComponent(status));
}

function dueDateAfterDays(days:number){
  return new Intl.DateTimeFormat("en-CA",{timeZone:"Africa/Kampala"}).format(new Date(Date.now()+days*86_400_000));
}
async function isAutoFollowupEnabled(client:Awaited<ReturnType<typeof createClient>>,brandId:string){
  const {data}=await client.from("arstar_brand_publishing_queues").select("auto_crm_followups").eq("brand_id",brandId).maybeSingle();
  return data?.auto_crm_followups??true;
}

export async function createCrmLead(form:FormData){
  const {client,userId,brandId}=await authorizedBrand(form.get("brandId"));
  const name=textField(form,"contactName",140);
  const email=textField(form,"email",254);
  const phone=textField(form,"phone",40);
  const company=textField(form,"company",140);
  const source=textField(form,"source",20);
  const notes=textField(form,"notes",3000);
  const nextAction=textField(form,"nextAction",240);
  const allowDuplicate=form.get("allowDuplicate")==="yes";
  const returnTo=textField(form,"returnTo",120);
  const safeCommunityReturn=returnTo.startsWith("/dashboard/community")&&!returnTo.includes("//");
  if(name.length<2||(!email&&!phone)||!SOURCES.has(source)|| (email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))){
    if(safeCommunityReturn)redirect("/dashboard/community?brand="+encodeURIComponent(brandId)+"&leadStatus=invalid");
    back(brandId,"invalid");
  }
  if(!allowDuplicate&&!safeCommunityReturn){
    const checks:Promise<{data:{id:string}|null;error:unknown}>[]=[];
    if(email){
      checks.push(Promise.resolve(client.from("brandmind_crm_leads").select("id").eq("brand_id",brandId).ilike("email",email).limit(1).maybeSingle()));
    }
    if(phone){
      checks.push(Promise.resolve(client.from("brandmind_crm_leads").select("id").eq("brand_id",brandId).eq("phone",phone).limit(1).maybeSingle()));
    }
    const existing=await Promise.all(checks);
    if(existing.some(r=>r.data?.id)){
      back(brandId,"duplicate");
    }
  }
  const autoFollowup=await isAutoFollowupEnabled(client,brandId);
  const resolvedNextAction=nextAction||(autoFollowup?"Initial outreach within 24h":"");
  const {data:inserted,error}=await client.from("brandmind_crm_leads").insert({
    brand_id:brandId,created_by:userId,contact_name:name,
    email:email||null,phone:phone||null,company:company||null,
    source,notes:notes||null,next_action:resolvedNextAction||null,stage:"new",
  }).select("id").single();
  if(error||!inserted){
    if(safeCommunityReturn)redirect("/dashboard/community?brand="+encodeURIComponent(brandId)+"&leadStatus=failed");
    back(brandId,"failed");
  }
  if(autoFollowup){
    await client.from("brandmind_crm_followups").insert({
      brand_id:brandId,
      lead_id:inserted.id,
      title:(resolvedNextAction+": "+name).slice(0,160),
      due_on:dueDateAfterDays(1),
      assigned_to:userId,
      created_by:userId,
    });
  }
  revalidatePath("/dashboard/crm");
  if(safeCommunityReturn){
    revalidatePath("/dashboard/community");
    redirect("/dashboard/community?brand="+encodeURIComponent(brandId)+"&leadStatus=created");
  }
  back(brandId,"created");
}

export async function updateCrmLeadStage(form:FormData){
  const {client,userId,brandId}=await authorizedBrand(form.get("brandId"));
  const id=textField(form,"leadId",36);
  const stage=textField(form,"stage",20);
  if(!UUID.test(id)||!STAGES.has(stage))back(brandId,"invalid");
  const {data,error}=await client.from("brandmind_crm_leads")
    .update({stage,updated_at:new Date().toISOString()})
    .eq("id",id).eq("brand_id",brandId).select("id,contact_name,next_action").maybeSingle();
  if(error||!data)back(brandId,"failed");
  if(stage==="won"||stage==="lost"){
    // Suppress redundant reminders once a deal reaches a terminal outcome.
    await client.from("brandmind_crm_followups")
      .update({status:"done",completed_at:new Date().toISOString()})
      .eq("brand_id",brandId).eq("lead_id",id).eq("assigned_to",userId).eq("status","open");
  }else if((stage==="qualified"||stage==="proposal")&&(await isAutoFollowupEnabled(client,brandId))){
    const {data:openExisting}=await client.from("brandmind_crm_followups")
      .select("id").eq("brand_id",brandId).eq("lead_id",id).eq("status","open").limit(1).maybeSingle();
    if(!openExisting){
      const title=stage==="proposal"?`Follow up proposal: ${data.contact_name}`:`Check in with ${data.contact_name}`;
      await client.from("brandmind_crm_followups").insert({
        brand_id:brandId,lead_id:id,title:title.slice(0,160),due_on:dueDateAfterDays(3),assigned_to:userId,created_by:userId,
      });
      if(!data.next_action){
        await client.from("brandmind_crm_leads").update({next_action:title.slice(0,240)}).eq("id",id).eq("brand_id",brandId);
      }
    }
  }
  revalidatePath("/dashboard/crm");
  back(brandId,"updated");
}

export async function quickScheduleLeadAction(form:FormData){
  const {client,userId,brandId}=await authorizedBrand(form.get("brandId"));
  const leadId=textField(form,"leadId",36);
  const title=textField(form,"title",160);
  const days=Math.max(1,Math.min(30,Number(form.get("daysAhead"))||1));
  if(!UUID.test(leadId)||!title)back(brandId,"task_invalid");
  const due=dueDateAfterDays(days);
  if(!validFollowupDate(due))back(brandId,"task_invalid");
  const {data:lead}=await client.from("brandmind_crm_leads").select("id").eq("brand_id",brandId).eq("id",leadId).maybeSingle();
  if(!lead)back(brandId,"task_invalid");
  const [{error:leadErr},{error:taskErr}]=await Promise.all([
    client.from("brandmind_crm_leads").update({next_action:title,updated_at:new Date().toISOString()}).eq("id",leadId).eq("brand_id",brandId),
    client.from("brandmind_crm_followups").insert({brand_id:brandId,lead_id:leadId,title,due_on:due,assigned_to:userId,created_by:userId}),
  ]);
  if(leadErr||taskErr)back(brandId,"task_failed");
  revalidatePath("/dashboard/crm");
  back(brandId,"task_created");
}

function followupBack(brandId:string,status:string):never{
 redirect("/dashboard/crm?view=followups&brand="+encodeURIComponent(brandId)+"&status="+encodeURIComponent(status));
}
export async function createCrmFollowup(form:FormData){
 const {client,userId,brandId}=await authorizedBrand(form.get("brandId"));
 const leadId=textField(form,"leadId",36),title=textField(form,"title",160),due=textField(form,"dueOn",10);
 if(!UUID.test(leadId)||!title||!validFollowupDate(due))followupBack(brandId,"task_invalid");
 const {data:lead,error:leadError}=await client.from("brandmind_crm_leads").select("id").eq("brand_id",brandId).eq("id",leadId).maybeSingle();
 if(leadError||!lead)followupBack(brandId,"task_invalid");
 const {error}=await client.from("brandmind_crm_followups").insert({brand_id:brandId,lead_id:leadId,title,due_on:due,assigned_to:userId,created_by:userId});
 if(error)followupBack(brandId,"task_failed");
 revalidatePath("/dashboard/crm");followupBack(brandId,"task_created");
}
export async function updateCrmFollowup(form:FormData){
 const {client,userId,brandId}=await authorizedBrand(form.get("brandId"));
 const id=textField(form,"taskId",36),next=textField(form,"next",10);
 if(!UUID.test(id)||(next!=="open"&&next!=="done"))followupBack(brandId,"task_invalid");
 const {data,error}=await client.from("brandmind_crm_followups").update({status:next,completed_at:next==="done"?new Date().toISOString():null}).eq("brand_id",brandId).eq("id",id).eq("assigned_to",userId).eq("status",next==="done"?"open":"done").select("id").maybeSingle();
 if(error||!data)followupBack(brandId,"task_failed");
 revalidatePath("/dashboard/crm");followupBack(brandId,"task_updated");
}

function contactBack(brandId:string,leadId:string,status:string):never{
 redirect("/dashboard/crm/contacts/"+encodeURIComponent(leadId)+"?brand="+encodeURIComponent(brandId)+"&status="+encodeURIComponent(status));
}
async function authorizedContact(form:FormData){
 const scope=await authorizedBrand(form.get("brandId"));
 const leadId=textField(form,"leadId",36);
 if(!UUID.test(leadId))back(scope.brandId,"invalid");
 const {data:lead,error}=await scope.client.from("brandmind_crm_leads").select("id,email").eq("brand_id",scope.brandId).eq("id",leadId).maybeSingle();
 if(error||!lead)back(scope.brandId,"failed");
 return {...scope,leadId,lead};
}
export async function updateCrmContact(form:FormData){
 const {client,brandId,leadId}=await authorizedContact(form);
 const name=textField(form,"contactName",140),email=textField(form,"email",254),phone=textField(form,"phone",40),company=textField(form,"company",140);
 if(name.length<2||(!email&&!phone)||(email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)))contactBack(brandId,leadId,"invalid");
 const {data,error}=await client.from("brandmind_crm_leads").update({contact_name:name,email:email||null,phone:phone||null,company:company||null,updated_at:new Date().toISOString()}).eq("brand_id",brandId).eq("id",leadId).select("id").maybeSingle();
 if(error||!data)contactBack(brandId,leadId,"failed");
 revalidatePath("/dashboard/crm");contactBack(brandId,leadId,"saved");
}
export async function addCrmContactEvent(form:FormData){
 const {client,userId,brandId,leadId}=await authorizedContact(form);
 const kind=textField(form,"kind",20),body=textField(form,"body",2000);
 if((kind!=="note"&&kind!=="opt_out")||!body||(kind==="opt_out"&&form.get("confirmed")!=="yes"))contactBack(brandId,leadId,"invalid");
 const {error}=await client.from("brandmind_crm_contact_events").insert({brand_id:brandId,lead_id:leadId,kind,body,created_by:userId});
 if(error)contactBack(brandId,leadId,"failed");
 revalidatePath("/dashboard/crm");contactBack(brandId,leadId,"saved");
}
export async function saveCrmEmailDraft(form:FormData){
 const {client,userId,brandId,leadId,lead}=await authorizedContact(form);
 const subject=textField(form,"subject",200),body=textField(form,"body",8000),draftId=textField(form,"draftId",36);
 if(!subject||!body||!lead.email||(draftId&&!UUID.test(draftId)))contactBack(brandId,leadId,"invalid");
 const block=await client.from("brandmind_crm_contact_events").select("id",{count:"exact",head:true}).eq("brand_id",brandId).eq("lead_id",leadId).eq("kind","opt_out");
 if(block.error||block.count===null||block.count>0)contactBack(brandId,leadId,"blocked");
 const result=draftId?await client.from("brandmind_crm_email_drafts").update({subject,body,updated_at:new Date().toISOString()}).eq("brand_id",brandId).eq("lead_id",leadId).eq("id",draftId).eq("created_by",userId).select("id").maybeSingle():await client.from("brandmind_crm_email_drafts").insert({brand_id:brandId,lead_id:leadId,subject,body,created_by:userId}).select("id").single();
 if(result.error||!result.data)contactBack(brandId,leadId,"failed");
 revalidatePath("/dashboard/crm");contactBack(brandId,leadId,"saved");
}

export async function recordCrmLeadOutcome(form:FormData){
 const {client,userId,brandId,leadId}=await authorizedContact(form);
 let validated;
 try{
  validated=validateLeadOutcome({
   outcomeType:textField(form,"outcomeType",40),
   outcomeValue:textField(form,"outcomeValue",40),
   outcomeCurrency:textField(form,"outcomeCurrency",10),
   outcomeNotes:textField(form,"outcomeNotes",1000),
   nextAction:textField(form,"nextAction",240),
  });
 }catch{
  contactBack(brandId,leadId,"invalid");
 }
 const nowIso=new Date().toISOString();
 const {data,error}=await client.from("brandmind_crm_leads").update({
  outcome_type:validated.outcomeType,
  outcome_value:validated.outcomeValue,
  outcome_currency:validated.outcomeCurrency,
  outcome_notes:validated.outcomeNotes,
  outcome_recorded_at:nowIso,
  next_action:validated.nextAction,
  updated_at:nowIso,
 }).eq("brand_id",brandId).eq("id",leadId).select("id").maybeSingle();
 if(error||!data)contactBack(brandId,leadId,"failed");
 const summaryParts=[
  `Outcome: ${validated.outcomeType}`,
  validated.outcomeValue!==null&&validated.outcomeCurrency?`Value: ${validated.outcomeCurrency} ${validated.outcomeValue}`:"",
  validated.nextAction?`Next: ${validated.nextAction}`:"",
  validated.outcomeNotes||"",
 ].filter(Boolean);
 await client.from("brandmind_crm_contact_events").insert({
  brand_id:brandId,
  lead_id:leadId,
  kind:"note",
  body:summaryParts.join(" · ").slice(0,2000),
  created_by:userId,
 });
 revalidatePath("/dashboard/crm");
 revalidatePath(`/dashboard/crm/contacts/${leadId}`);
 contactBack(brandId,leadId,"saved");
}

const INBOX_STATES_MUTABLE=new Set(["open","pending","resolved","archived"]);
function inboxBack(brandId:string,conversationId:string,status:string):never{
 redirect("/dashboard/crm/inbox?brand="+encodeURIComponent(brandId)+"&conversation="+encodeURIComponent(conversationId)+"&status="+encodeURIComponent(status));
}

export async function convertWhatsAppConversationToLead(form:FormData){
 const {client,userId,brandId}=await authorizedBrand(form.get("brandId"));
 const conversationId=textField(form,"conversationId",36);
 if(!UUID.test(conversationId))redirect("/dashboard/crm/inbox?brand="+encodeURIComponent(brandId)+"&status=action_invalid");
 const contactName=textField(form,"contactName",140);
 const notes=textField(form,"notes",2000);
 const {data,error}=await client.rpc("arstar_convert_whatsapp_to_lead",{
  p_brand:brandId,
  p_conversation:conversationId,
  p_user:userId,
  p_contact_name:contactName||null,
  p_notes:notes||null,
 });
 if(error||!data)inboxBack(brandId,conversationId,"action_failed");
 revalidatePath("/dashboard/crm");
 revalidatePath("/dashboard/crm/inbox");
 inboxBack(brandId,conversationId,"lead_linked");
}

export async function updateWhatsAppConversationState(form:FormData){
 const {client,brandId}=await authorizedBrand(form.get("brandId"));
 const conversationId=textField(form,"conversationId",36);
 const nextState=textField(form,"state",20);
 if(!UUID.test(conversationId)||!INBOX_STATES_MUTABLE.has(nextState))redirect("/dashboard/crm/inbox?brand="+encodeURIComponent(brandId)+"&status=action_invalid");
 const {data,error}=await client.from("brandmind_whatsapp_conversations")
  .update({state:nextState,updated_at:new Date().toISOString()})
  .eq("brand_id",brandId).eq("id",conversationId).select("id").maybeSingle();
 if(error||!data)inboxBack(brandId,conversationId,"action_failed");
 revalidatePath("/dashboard/crm/inbox");
 inboxBack(brandId,conversationId,"state_updated");
}
