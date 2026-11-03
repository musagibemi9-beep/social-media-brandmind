import {NextResponse} from "next/server";
import {createClient} from "@/lib/supabase/server";
import {generateRecurrencePreview,type RecurrenceRule} from "@/lib/publishing/recurrence-preview";
import {getActiveWorkspace,listMyWorkspacesAndBrands} from "@/lib/workspaces/workspace-service";

export const runtime="nodejs";

async function scope(){
  const db=await createClient();
  const {data,error}=await db.auth.getClaims();
  if(error||!data?.claims?.sub)return null;
  const ws=await getActiveWorkspace(await listMyWorkspacesAndBrands());
  return ws?{db,brands:new Set(ws.brands.map(b=>b.id))}:null;
}
function invalid(error:string,status=400){return NextResponse.json({error},{status});}

export async function GET(){
  try{
    const s=await scope();if(!s)return invalid("Authentication or workspace required.",401);
    if(!s.brands.size)return NextResponse.json({campaigns:[]});
    const {data,error}=await s.db.from("recurring_campaigns")
      .select("id,brand_id,name,template_caption,rule,time_zone,local_time,start_date,end_date,status,created_at,recurring_draft_occurrences(id,local_date,scheduled_at,status,recurring_prepared_drafts(content_id))")
      .in("brand_id",[...s.brands]).order("created_at",{ascending:false}).limit(50);
    if(error)throw new Error(error.message);
    return NextResponse.json({campaigns:data??[]},{headers:{"Cache-Control":"no-store"}});
  }catch{return invalid("Unable to load recurring campaigns.",500);}
}

export async function POST(request:Request){
  try{
    const s=await scope();if(!s)return invalid("Authentication or workspace required.",401);
    const body=await request.json().catch(()=>null) as Record<string,unknown>|null;
    if(!body)return invalid("Invalid campaign payload.");
    const brandId=typeof body.brandId==="string"?body.brandId:"";
    if(!s.brands.has(brandId))return invalid("Brand not in active workspace.",403);
    const name=typeof body.name==="string"?body.name.trim():"";
    const caption=typeof body.caption==="string"?body.caption:"";
    if(!name||name.length>140||caption.length>10000)return invalid("Name or template length is invalid.");
    if(typeof body.frequency!=="string")return invalid("Choose a recurrence.");
    const frequency=body.frequency;
    let rule:RecurrenceRule;
    if(frequency==="daily")rule={frequency:"daily"};
    else if(frequency==="weekly")rule={frequency:"weekly",weekdays:Array.isArray(body.weekdays)?body.weekdays.filter((n):n is number=>typeof n==="number"):[]};
    else if(frequency==="monthly")rule={frequency:"monthly",dayOfMonth:typeof body.dayOfMonth==="number"?body.dayOfMonth:0};
    else return invalid("Unsupported recurrence.");
    const startDate=typeof body.startDate==="string"?body.startDate:"";
    const endDate=typeof body.endDate==="string"?body.endDate:"";
    const localTime=typeof body.localTime==="string"?body.localTime:"";
    const timeZone=typeof body.timeZone==="string"?body.timeZone:"";
    let plan;
    try{plan=generateRecurrencePreview({startDate,endDate,localTime,timeZone,rule});}
    catch(e){return invalid(e instanceof Error?e.message:"Invalid recurrence.");}
    if(plan.truncated)return invalid("Reduce the requested date range.");
    const future=plan.occurrences.filter(x=>Date.parse(x.scheduledAt)>Date.now());
    if(!future.length)return invalid("At least one future recurrence date is required.");
    const {data,error}=await s.db.rpc("create_recurring_draft_campaign",{
      p_brand_id:brandId,p_name:name,p_caption:caption,p_rule:rule,
      p_time_zone:timeZone,p_local_time:localTime,p_start_date:startDate,p_end_date:endDate,
      p_occurrences:future.map(x=>({local_date:x.localDate,scheduled_at:x.scheduledAt})),
    });
    if(error)throw new Error(error.message);
    return NextResponse.json({id:data,created:future.length,skipped:plan.skippedNonexistentLocalTimes.length,status:"paused"},{status:201});
  }catch{return invalid("Could not save this recurrence. Check setup and permissions.",500);}
}

export async function PATCH(request:Request){
  try{
    const s=await scope();if(!s)return invalid("Authentication or workspace required.",401);
    const body=await request.json().catch(()=>null) as Record<string,unknown>|null;
    const id=typeof body?.id==="string"?body.id:"";
    const status=body?.status;
    if(!id||!["paused","active","canceled"].includes(String(status)))return invalid("Invalid status update.");
    const {data:prior,error:lookupError}=await s.db.from("recurring_campaigns")
      .select("id,brand_id,status").eq("id",id).maybeSingle();
    if(lookupError)throw lookupError;
    if(!prior||!s.brands.has(prior.brand_id))return invalid("Campaign not found.",404);
    if(prior.status==="canceled")return invalid("Canceled campaigns cannot be reactivated.",409);
    const {data,error}=await s.db.from("recurring_campaigns")
      .update({status}).eq("id",id).eq("status",prior.status)
      .select("id,status").maybeSingle();
    if(error)throw error;
    if(!data)return invalid("Campaign changed. Refresh and retry.",409);
    return NextResponse.json(data);
  }catch{return invalid("Unable to change campaign status.",500);}
}
