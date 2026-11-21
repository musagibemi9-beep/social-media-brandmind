import "server-only";
import {META_WHATSAPP_GRAPH_VERSION,validMetaId} from "./whatsapp-embedded-signup";
const base="https://graph.facebook.com/"+META_WHATSAPP_GRAPH_VERSION;
async function getMeta(path:string,token:string){
 const response=await fetch(base+path,{headers:{Authorization:"Bearer "+token},cache:"no-store",redirect:"error",signal:AbortSignal.timeout(15000)});
 if(!response.ok)throw new Error("Meta authorization/verification failed.");
 const json:unknown=await response.json();
 if(!json||typeof json!=="object"||Array.isArray(json))throw new Error("Invalid Meta API response.");
 return json as Record<string,unknown>;
}
export async function exchangeWhatsAppSignupCode(code:string):Promise<string>{
 const app=process.env.META_WHATSAPP_APP_ID,secret=process.env.META_WHATSAPP_APP_SECRET;
 if(!app||!secret)throw new Error("WhatsApp Meta app credentials missing.");
 const params=new URLSearchParams({client_id:app,client_secret:secret,code});
 // Never put the app secret in a URL where it may appear in request logs.
 const response=await fetch(base+"/oauth/access_token",{
  method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:params,
  cache:"no-store",redirect:"error",signal:AbortSignal.timeout(15000),
 });
 if(!response.ok)throw new Error("Meta did not authorize this business account.");
 const body:unknown=await response.json();const token=(body as {access_token?:unknown}|null)?.access_token;
 if(typeof token!=="string"||token.length<20)throw new Error("Meta did not return an authorization token.");
 return token;
}
export async function verifyWhatsAppBusinessPhone(token:string,wabaId:string,phoneId:string){
 if(!validMetaId(wabaId)||!validMetaId(phoneId))throw new Error("Invalid WhatsApp business ID.");
 const waba=await getMeta("/"+encodeURIComponent(wabaId)+"?fields=id",token);
 if(waba.id!==wabaId)throw new Error("Authorized WABA not found.");
 const phones=await getMeta("/"+encodeURIComponent(wabaId)+"/phone_numbers?fields=id,display_phone_number&limit=100",token);
 if(!Array.isArray(phones.data))throw new Error("WhatsApp phone inventory unavailable.");
 const found=(phones.data as Array<{id?:unknown;display_phone_number?:unknown}>).find(p=>p.id===phoneId);
 if(!found)throw new Error("This phone does not belong to the authorized business.");
 return {displayPhone:typeof found.display_phone_number==="string"?found.display_phone_number:null};
}
