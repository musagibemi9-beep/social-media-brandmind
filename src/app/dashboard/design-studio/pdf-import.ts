import {blank,layer,validateDesign,type Design} from "./model";
export type PdfMode="visual"|"text";
type PdfPage={width:number;height:number;src?:string;items?:unknown[]};
export function pdfPages(raw:unknown,mode:PdfMode):Design[]{
 if(!Array.isArray(raw)||!raw.length||raw.length>12)throw Error("Invalid page response.");
 return raw.map((value,i)=>{const p=value as PdfPage;const d=blank(Math.round(p.width),Math.round(p.height));d.name="PDF page "+(i+1);
  if(!Number.isFinite(p.width)||!Number.isFinite(p.height)||p.width<64||p.height<64||p.width>4096||p.height>4096)throw Error("Invalid PDF page dimensions.");
  if(mode==="visual"){d.layers=[layer("image",{name:"PDF page image",x:0,y:0,w:d.width,h:d.height,src:p.src??"",fit:"meet",locked:true})]}
  else d.layers=(Array.isArray(p.items)?p.items.slice(0,150):[]).map((a)=>layer("text",{...(a&&typeof a==="object"?Object.fromEntries(Object.entries(a).filter(([k])=>["text","x","y","w","h","fontSize","rotation"].includes(k))):{}),name:"PDF text",fill:"#142642"}));
  return validateDesign(d);
 });
}
export async function readPdf(file:File,mode:PdfMode,onProgress:(s:string)=>void,signal?:AbortSignal):Promise<{pages:Design[];totalPages:number}>{
 if(file.size>20_000_000||file.size<5)throw Error("Choose a PDF under 20 MB.");const bytes=await file.arrayBuffer();if(new TextDecoder().decode(bytes.slice(0,5))!=="%PDF-")throw Error("Not a PDF file.");
 return new Promise((resolve,reject)=>{const iframe=document.createElement("iframe");iframe.sandbox.add("allow-scripts");iframe.hidden=true;iframe.title="Isolated PDF import";iframe.src="/design-studio/pdf-import.html";let sent=false,done=false;const id=crypto.randomUUID();
 const finish=(error?:Error,result?:{pages:Design[];totalPages:number})=>{if(done)return;done=true;clearTimeout(timer);window.removeEventListener("message",listener);signal?.removeEventListener("abort",cancel);iframe.remove();if(error)reject(error);else if(result)resolve(result);else reject(Error("No PDF result."))};
 const cancel=()=>finish(Error("PDF import cancelled."));
 const listener=(e:MessageEvent)=>{if(e.source!==iframe.contentWindow||e.origin!=="null")return;const msg=e.data;if(msg?.type==="bm:pdf-ready"&&!sent){sent=true;iframe.contentWindow?.postMessage({type:"bm:pdf",id,mode,bytes},"*",[bytes]);return}if(msg?.id!==id)return;if(msg.type==="progress")onProgress(String(msg.message));else if(msg.type==="error")finish(Error(String(msg.message)));else if(msg.type==="result"){try{finish(undefined,{pages:pdfPages(msg.pages,mode),totalPages:Number(msg.totalPages)})}catch(e){finish(e instanceof Error?e:Error("Invalid PDF result."))}}};
 const timer=setTimeout(()=>finish(Error("PDF import timed out. Check browser and network access.")),180000);window.addEventListener("message",listener);signal?.addEventListener("abort",cancel,{once:true});if(signal?.aborted){cancel();return}document.body.append(iframe);
 });
}
