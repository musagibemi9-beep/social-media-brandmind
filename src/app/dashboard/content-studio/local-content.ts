import { validateGeneratedBrandContent, type ContentTask, type GeneratedBrandContent } from "@/lib/ai/generation-contract";

export type StudioInput={brandId:string;task:ContentTask;prompt:string;existingDraft:string;platform:string;objective:string;sourceUrl:string};
export async function generateLocalStudioContent(input:StudioInput,onProgress:(message:string)=>void,signal:AbortSignal):Promise<GeneratedBrandContent>{
 const context=await fetch("/api/ai/decision",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({brandId:input.brandId,mode:"context"}),signal});
 const payload=await context.json() as {knownContext?:unknown;error?:string};
 if(!context.ok||!payload.knownContext)throw Error(payload.error||"Approved brand context could not be loaded.");
 if(signal.aborted)throw Error("Generation cancelled.");
 return new Promise((resolve,reject)=>{
  let worker:Worker;
  try{worker=new Worker("/ai/local-reasoner.worker.js",{type:"module"})}catch{reject(Error("This browser could not start the local AI worker."));return}
  let settled=false;
  const finish=(error?:Error,value?:GeneratedBrandContent)=>{
   if(settled)return;settled=true;clearTimeout(timeout);signal.removeEventListener("abort",cancel);worker.terminate();
   if(error)reject(error);else if(value)resolve(value);else reject(Error("No usable result."));
  };
  const cancel=()=>finish(Error("Generation cancelled."));
  const timeout=setTimeout(()=>finish(Error("Local generation timed out. Try a shorter task or a browser with more available memory.")),300000);
  signal.addEventListener("abort",cancel,{once:true});
  if(signal.aborted){cancel();return}
  worker.onerror=()=>finish(Error("Local AI could not start. Check browser support and model download access."));
  worker.onmessage=event=>{
   const message=event.data;
   if(message?.type==="progress"){onProgress(String(message.message||"Working locally…"));return}
   if(message?.type==="error"){finish(Error(String(message.message||"Local AI failed.")));return}
   if(message?.type==="studio_content_result"){
    const validated=validateGeneratedBrandContent(message.result,input.task);
    if(!validated.valid){finish(Error(validated.reason));return}
    finish(undefined,validated.generated);
   }
  };
  try{worker.postMessage({task:"generate_content_studio",input:{task:input.task,prompt:input.prompt.slice(0,6000),existingDraft:input.existingDraft.slice(0,5000),platform:input.platform,objective:input.objective.slice(0,500),sourceUrl:input.sourceUrl.slice(0,500)},knownContext:payload.knownContext})}
  catch{finish(Error("Could not send the brief to the local worker."))}
 });
}
