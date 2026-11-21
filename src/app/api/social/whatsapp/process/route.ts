import {NextResponse} from "next/server";
import {createAdminClient} from "@/lib/supabase/admin";
import {timingSafeEqual} from "node:crypto";

export const runtime="nodejs";
export const maxDuration=60;
function authorized(request:Request):boolean{
 const expected=process.env.WHATSAPP_PROCESSOR_SECRET;
 const raw=request.headers.get("authorization")??"";
 if(!expected||!raw.startsWith("Bearer "))return false;
 const provided=Buffer.from(raw.slice(7),"utf8"),target=Buffer.from(expected,"utf8");
 return provided.length===target.length&&timingSafeEqual(provided,target);
}
export async function POST(request:Request){
 if(!authorized(request))return NextResponse.json({error:"Unauthorized."},{status:401});
 if(process.env.WHATSAPP_INBOX_PROCESSOR_ENABLED!=="true")
   return NextResponse.json({error:"WhatsApp inbox processing is not enabled."},{status:503});
 try{
  const db=createAdminClient();
  const {data,error}=await db.from("brandmind_whatsapp_inbound_events")
   .select("id").eq("status","pending").order("received_at",{ascending:true}).limit(10);
  if(error)return NextResponse.json({error:"Inbox queue is unavailable."},{status:503});
  let processed=0,failed=0;
  for(const event of data??[]){
    const result=await db.rpc("brandmind_whatsapp_process_inbound_event",{p_event_id:event.id});
    if(result.error){failed++;continue}
    if(typeof result.data==="string"&&result.data.startsWith("processed:"))processed++;
  }
  return NextResponse.json({processed,failed,examined:data?.length??0},
    {status:failed?503:200,headers:{"Cache-Control":"no-store"}});
 }catch{return NextResponse.json({error:"Inbox processing is unavailable."},{status:503})}
}
