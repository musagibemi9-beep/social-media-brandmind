/**
 * Validate individual WhatsApp Cloud API notification fields before transforming
 * signed, tenant-mapped events into inbox records. Pure: no DB or provider access.
 */
export type WhatsAppMessageDraft={
 providerId:string;customerWaId:string;mediaType:"text"|"image"|"video"|"audio"|"document"|"sticker"|"location"|"interactive"|"reaction"|"unsupported";
 body:string|null;providerTimestamp:string|null;
};
const record=(value:unknown):Record<string,unknown>|null=>
 value!==null&&typeof value==="object"&&!Array.isArray(value)?value as Record<string,unknown>:null;
const waId=(value:unknown)=>typeof value==="string"&&/^[0-9]{5,40}$/.test(value);
const providerId=(value:unknown)=>typeof value==="string"&&value.length>=5&&value.length<=250;
const isoTime=(value:unknown)=>{
 if(typeof value!=="string"||!/^\d{9,12}$/.test(value))return null;
 const milliseconds=Number(value)*1000;
 return Number.isSafeInteger(milliseconds)&&milliseconds>=0&&milliseconds<Date.UTC(2100,0,1)
  ?new Date(milliseconds).toISOString():null;
};
export function normalizeWhatsAppMessages(value:unknown):WhatsAppMessageDraft[]|null {
 const payload=record(value);
 if(!payload)return null;
 const messages=payload.messages;
 // A status-only webhook is valid and contains no message to store.
 if(messages===undefined)return [];
 if(!Array.isArray(messages)||messages.length>100)return null;
 const normalized:WhatsAppMessageDraft[]=[];
 for(const item of messages){
  const msg=record(item);
  if(!msg||!providerId(msg.id)||!waId(msg.from))return null;
  const kind=typeof msg.type==="string"&&
   ["text","image","video","audio","document","sticker","location","interactive","reaction"].includes(msg.type)
   ?msg.type as WhatsAppMessageDraft["mediaType"]:"unsupported";
  const body=kind==="text"?record(msg.text)?.body:null;
  if(kind==="text"&&(typeof body!=="string"||body.length>12000))return null;
  normalized.push({
    providerId:msg.id as string,
    customerWaId:msg.from as string,
    mediaType:kind,
    body:typeof body==="string"?body:null,
    providerTimestamp:isoTime(msg.timestamp),
  });
 }
 return normalized;
}
export function normalizeWhatsAppStatuses(value:unknown){
 const payload=record(value);
 if(!payload)return null;
 if(payload.statuses===undefined)return [];
 if(!Array.isArray(payload.statuses)||payload.statuses.length>100)return null;
 const statuses: Array<{providerId:string;status:"sent"|"delivered"|"read"|"failed";providerTimestamp:string|null}>=[];
 for(const raw of payload.statuses){
  const item=record(raw);
  if(!item||!providerId(item.id)||typeof item.status!=="string"||
   !["sent","delivered","read","failed"].includes(item.status))return null;
  statuses.push({providerId:item.id as string,status:item.status as "sent"|"delivered"|"read"|"failed",
   providerTimestamp:isoTime(item.timestamp)});
 }
 return statuses;
}
