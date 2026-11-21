import {createHash,randomBytes} from "node:crypto";
export const META_WHATSAPP_GRAPH_VERSION="v24.0";
export const stateDigest=(state:string)=>createHash("sha256").update(state).digest("hex");
export function newWhatsAppSignupState(){return randomBytes(32).toString("base64url")}
export const validSignupState=(v:unknown):v is string=>typeof v==="string"&&/^[A-Za-z0-9_-]{43}$/.test(v);
export const validMetaId=(v:unknown):v is string=>typeof v==="string"&&/^\d{5,100}$/.test(v);
export const validMetaCode=(v:unknown):v is string=>typeof v==="string"&&v.length>=10&&v.length<=2048&&/^[a-zA-Z0-9_.-]+$/.test(v);
export const validUuid=(v:unknown):v is string=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v);
export function isMetaMessageOrigin(origin:string):boolean{
 try{const url=new URL(origin);return url.protocol==="https:"&&["www.facebook.com","web.facebook.com","facebook.com"].includes(url.hostname)}catch{return false}
}
export function parseEmbeddedSignupFinish(raw:unknown):{wabaId:string;phoneNumberId:string}|null{
 let obj:unknown=raw;if(typeof raw==="string"){try{obj=JSON.parse(raw)}catch{return null}}
 if(!obj||typeof obj!=="object"||Array.isArray(obj))return null;
 const event=obj as {type?:unknown;event?:unknown;data?:unknown};
 if(event.type!=="WA_EMBEDDED_SIGNUP"||event.event!=="FINISH"||!event.data||typeof event.data!=="object")return null;
 const value=event.data as {waba_id?:unknown;phone_number_id?:unknown};
 return validMetaId(value.waba_id)&&validMetaId(value.phone_number_id)?{wabaId:value.waba_id,phoneNumberId:value.phone_number_id}:null;
}
