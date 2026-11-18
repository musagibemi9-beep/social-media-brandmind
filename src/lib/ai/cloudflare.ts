import "server-only";
export class CloudFailure extends Error {constructor(message:string,public status:number){super(message)}}
export function cloudReady(){return process.env.BRANDMIND_CLOUD_ADMIN_APPROVED==="true"&&process.env.BRANDMIND_CLOUD_FREE_PLAN_VERIFIED==="true"&&!!process.env.CLOUDFLARE_ACCOUNT_ID&&!!process.env.CLOUDFLARE_API_TOKEN}
const models={text:"@cf/meta/llama-3.2-3b-instruct",image:"@cf/black-forest-labs/flux-1-schnell"} as const;
export async function runWorkersAI(kind:keyof typeof models,body:Record<string,unknown>):Promise<unknown>{
 if(!cloudReady())throw new CloudFailure("Cloud AI is disabled.",503);
 const id=process.env.CLOUDFLARE_ACCOUNT_ID!;if(!/^[a-f0-9]{32}$/i.test(id))throw new CloudFailure("Cloud configuration invalid.",503);
 const response=await fetch("https://api.cloudflare.com/client/v4/accounts/"+id+"/ai/run/"+models[kind],{method:"POST",headers:{"Authorization":"Bearer "+process.env.CLOUDFLARE_API_TOKEN,"Content-Type":"application/json"},body:JSON.stringify(body),cache:"no-store",signal:AbortSignal.timeout(45000)});
 if(!response.ok)throw new CloudFailure(response.status===429?"Cloudflare quota or capacity limit reached. No paid fallback.":"Cloudflare request rejected (HTTP "+response.status+").",response.status===429?429:502);
 const raw=await response.json();if(raw?.success!==true)throw new CloudFailure("Cloudflare returned no usable result.",502);return raw;
}
export function parseModelJSON(raw:unknown):unknown{
 const data=raw as {result?:{response?:unknown}};const value=data?.result?.response;
 if(value&&typeof value==="object")return value;
 if(typeof value!=="string")throw new CloudFailure("Cloud AI returned no text.",502);
 try{return JSON.parse(value.trim().replace(/^\s*```(?:json)?\s*/i,"").replace(/\s*```\s*$/,""))}catch{throw new CloudFailure("Cloud model returned an invalid JSON structure. No draft changed.",502)}
}
