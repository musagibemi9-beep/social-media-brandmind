import "server-only";
import {createAdminClient} from "@/lib/supabase/admin";
import {extractWhatsAppInboundChanges} from "./whatsapp-inbound";
import {resolveVerifiedWhatsAppTenant} from "./whatsapp-tenant-routing";

/** Transaction-safe enough for duplicate deliveries: unique key + upsert ignoreDuplicates.
 * A partial database write is not acknowledged; Meta retries, and existing rows dedupe.
 * No message dispatch or customer notifications happen here.
 */
export async function persistVerifiedWhatsAppEvents(payload:unknown):Promise<{ok:true;count:number}|{ok:false;reason:"invalid"|"unmapped"|"storage"}>{
  const changes=extractWhatsAppInboundChanges(payload);
  if(!changes)return {ok:false,reason:"invalid"};
  const db=createAdminClient();
  const rows:{connection_id:string;brand_id:string;event_key:string;event_type:string;payload:Record<string,unknown>}[]=[];
  // Check all business ownership mappings before inserting ANY event from a mixed callback.
  for(const item of changes){
    const {data,error}=await db.from("brandmind_whatsapp_connections")
      .select("id,brand_id,waba_id,phone_number_id,status,verified_at")
      .eq("waba_id",item.wabaId).eq("phone_number_id",item.phoneNumberId)
      .eq("status","connected").not("verified_at","is",null).limit(2);
    if(error)return {ok:false,reason:"storage"};
    const tenant=resolveVerifiedWhatsAppTenant(data,item);
    if(!tenant)return {ok:false,reason:"unmapped"};
    rows.push({connection_id:tenant.id,brand_id:tenant.brand_id,event_key:item.eventKey,
      event_type:item.field,payload:item.payload});
  }
  const {error}=await db.from("brandmind_whatsapp_inbound_events").upsert(rows,{
    onConflict:"connection_id,event_key",ignoreDuplicates:true,
  });
  if(error)return {ok:false,reason:"storage"};
  return {ok:true,count:changes.length};
}
