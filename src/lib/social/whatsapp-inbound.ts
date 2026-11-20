import {createHash} from "node:crypto";

/** A single signed Meta callback may contain multiple businesses/changes.
 * Every change must be mapped to a verified WABA + phone number before ACK.
 * Never trust a brand ID in provider content, or infer ownership from a phone number.
 */
export type WhatsAppInboundChange={
  wabaId:string;phoneNumberId:string;eventKey:string;field:string;payload:Record<string,unknown>;
};
export function extractWhatsAppInboundChanges(body:unknown):WhatsAppInboundChange[] | null{
  if(!body||typeof body!=="object"||Array.isArray(body))return null;
  const input=body as Record<string,unknown>;
  if(input.object!=="whatsapp_business_account"||!Array.isArray(input.entry)||input.entry.length===0||input.entry.length>50)return null;
  const events:WhatsAppInboundChange[]=[];
  for(const entry of input.entry){
    if(!entry||typeof entry!=="object"||Array.isArray(entry))return null;
    const e=entry as Record<string,unknown>;
    if(typeof e.id!=="string"||!/^[0-9]{5,100}$/.test(e.id)||!Array.isArray(e.changes)||e.changes.length===0||e.changes.length>100)return null;
    for(const change of e.changes){
      if(!change||typeof change!=="object"||Array.isArray(change))return null;
      const c=change as Record<string,unknown>;
      if(c.field!=="messages"||!c.value||typeof c.value!=="object"||Array.isArray(c.value))return null;
      const v=c.value as Record<string,unknown>;
      if(!v.metadata||typeof v.metadata!=="object"||Array.isArray(v.metadata))return null;
      const metadata=v.metadata as Record<string,unknown>;
      if(typeof metadata.phone_number_id!=="string"||!/^[0-9]{5,100}$/.test(metadata.phone_number_id))return null;
      // Digests are deterministic for provider retries; do not include local receipt timestamps.
      const digest=createHash("sha256").update(JSON.stringify([e.id,metadata.phone_number_id,change])).digest("hex");
      events.push({wabaId:e.id,phoneNumberId:metadata.phone_number_id,eventKey:digest,field:"messages",payload:c});
      if(events.length>200)return null;
    }
  }
  return events;
}
