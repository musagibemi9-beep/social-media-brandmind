"use server";

import { validFollowupDate } from "@/lib/crm/followup-date";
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

export async function createCrmLead(form:FormData){
  const {client,userId,brandId}=await authorizedBrand(form.get("brandId"));
  const name=textField(form,"contactName",140);
  const email=textField(form,"email",254);
  const phone=textField(form,"phone",40);
  const company=textField(form,"company",140);
  const source=textField(form,"source",20);
  const notes=textField(form,"notes",3000);
  if(name.length<2||(!email&&!phone)||!SOURCES.has(source)|| (email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))){
    back(brandId,"invalid");
  }
  const {error}=await client.from("brandmind_crm_leads").insert({
    brand_id:brandId,created_by:userId,contact_name:name,
    email:email||null,phone:phone||null,company:company||null,
    source,notes:notes||null,stage:"new",
  });
  if(error)back(brandId,"failed");
  revalidatePath("/dashboard/crm");
  back(brandId,"created");
}

export async function updateCrmLeadStage(form:FormData){
  const {client,brandId}=await authorizedBrand(form.get("brandId"));
  const id=textField(form,"leadId",36);
  const stage=textField(form,"stage",20);
  if(!UUID.test(id)||!STAGES.has(stage))back(brandId,"invalid");
  const {data,error}=await client.from("brandmind_crm_leads")
    .update({stage,updated_at:new Date().toISOString()})
    .eq("id",id).eq("brand_id",brandId).select("id").maybeSingle();
  if(error||!data)back(brandId,"failed");
  revalidatePath("/dashboard/crm");
  back(brandId,"updated");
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
