import "server-only";
import {linkedInAdminPages} from "./linkedin-pages-policy";
const headers=(token:string)=>({Authorization:"Bearer "+token,"Linkedin-Version":process.env.LINKEDIN_API_VERSION||"202608","X-Restli-Protocol-Version":"2.0.0"});
async function read(path:string,token:string){
 const r=await fetch("https://api.linkedin.com/rest/"+path,{headers:headers(token),cache:"no-store",redirect:"error",signal:AbortSignal.timeout(12000)});
 if(!r.ok)throw new Error("LinkedIn Page access unavailable. Verify Community Management approval.");
 return await r.json();
}
export async function listLinkedInAdminPages(token:string){
 const ids=new Set<string>();
 for(let start=0;start<100;start+=20){
 const data=await read("organizationAcls?q=roleAssignee&role=ADMINISTRATOR&state=APPROVED&count=20&start="+start,token);
 if(!Array.isArray(data.elements))throw new Error("LinkedIn Page roles unavailable.");
 for(const id of linkedInAdminPages(data.elements))ids.add(id);
 if(data.elements.length<20||!data.paging?.links?.some((l:{rel?:string})=>l.rel==="next"))break;
 }
 return [...ids];
}
export async function discoverLinkedInPages(token:string){
 const ids=await listLinkedInAdminPages(token);
 const pages:{id:string;name:string}[]=[];
 for(const id of ids.slice(0,20)){
 const data=await read("organizations/"+id+"?fields=id,localizedName",token);
 if(String(data.id)!==id||typeof data.localizedName!=="string"||!data.localizedName.trim())continue;
 pages.push({id,name:data.localizedName.slice(0,180)});
 }
 return pages;
}
