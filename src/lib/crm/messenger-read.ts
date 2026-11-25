import "server-only";
import {validMessengerConversationId,verifiedConversation} from "./messenger-policy";
type GraphRow=Record<string,unknown>;
function record(value:unknown):GraphRow|null{return value&&typeof value==="object"&&!Array.isArray(value)?value as GraphRow:null;}
function rows(value:unknown):GraphRow[]{const data=record(value)?.data;return Array.isArray(data)?data.flatMap(item=>{const r=record(item);return r?[r]:[]}):[];}
function short(value:unknown,max:number){return typeof value==="string"?value.slice(0,max):"";}
async function graph(path:string,token:string,fields:string,extra?:Record<string,string>){
 const url=new URL("https://graph.facebook.com/v24.0/"+path);
 url.searchParams.set("fields",fields);url.searchParams.set("limit","20");
 for(const [key,value] of Object.entries(extra??{}))url.searchParams.set(key,value);
 const res=await fetch(url,{headers:{Authorization:"Bearer "+token},cache:"no-store",redirect:"error",signal:AbortSignal.timeout(12000)});
 if(!res.ok)throw new Error("Provider access unavailable.");
 const payload=await res.json();
 if(!Array.isArray(record(payload)?.data))throw new Error("Provider response unavailable.");
 return rows(payload).slice(0,20);
}
export async function readMessengerPage(pageId:string,token:string,selected?:string){
 if(!/^\d{5,40}$/.test(pageId))throw new Error("Page unavailable.");
 const conversations=(await graph(pageId+"/conversations",token,"id,updated_time,participants",{platform:"messenger"})).flatMap(r=>{
 if(!validMessengerConversationId(r.id))return [];
 const participant=rows(r.participants).find(p=>typeof p.id==="string"&&p.id!==pageId);
 return [{id:r.id,name:short(participant?.name,160)||"Customer",updatedAt:short(r.updated_time,60)}];
 });
 if(!selected)return {conversations,messages:[],selected:null};
 if(!validMessengerConversationId(selected)||!verifiedConversation(conversations,selected))throw new Error("Conversation unavailable.");
 const messages=(await graph(encodeURIComponent(selected)+"/messages",token,"id,created_time,from,message")).map(r=>{
 const from=record(r.from);return {id:short(r.id,250),body:short(r.message,12000),direction:from?.id===pageId?"outbound":"inbound",createdAt:short(r.created_time,60)};
 }).filter(r=>r.id).reverse();
 return {conversations,messages,selected};
}
