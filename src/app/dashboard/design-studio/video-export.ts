import {layerPose,durationOf} from "./motion";
import type {Design,Layer} from "./model";
const svgNS="http://www.w3.org/2000/svg";
export function videoSupport(){return typeof MediaRecorder!=="undefined"&&typeof HTMLCanvasElement!=="undefined"&&typeof HTMLCanvasElement.prototype.captureStream==="function"}
export function videoMime(){if(!videoSupport())throw Error("This browser does not support local video recording.");const mime=["video/webm;codecs=vp9","video/webm;codecs=vp8","video/webm","video/mp4"].find(x=>MediaRecorder.isTypeSupported(x));if(!mime)throw Error("No supported video encoder in this browser.");return mime}
export function videoDimensions(w:number,h:number,max=720){const k=Math.min(1,max/Math.max(w,h));return{width:Math.max(2,Math.floor(w*k/2)*2),height:Math.max(2,Math.floor(h*k/2)*2)}}
export async function recordCanvas(canvas:HTMLCanvasElement,seconds:number,draw:(time:number)=>void,signal:AbortSignal,progress:(p:number)=>void):Promise<Blob>{
 const mime=videoMime();if(signal.aborted)throw Error("Export cancelled.");if(document.visibilityState!=="visible")throw Error("Keep this tab visible while recording.");
 draw(0);const stream=canvas.captureStream(24);let recorder:MediaRecorder;
 try{recorder=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:2500000})}catch(e){stream.getTracks().forEach(t=>t.stop());throw e}
 return new Promise((resolve,reject)=>{let frame=0,t0=0,settled=false,failure:Error|null=null;const chunks:Blob[]=[];
 const cleanup=()=>{cancelAnimationFrame(frame);signal.removeEventListener("abort",onAbort);document.removeEventListener("visibilitychange",onVisibility);stream.getTracks().forEach(t=>t.stop())};
 const complete=(err?:Error)=>{if(settled)return;settled=true;cleanup();if(err)reject(err);else{const blob=new Blob(chunks,{type:recorder.mimeType||mime});if(blob.size<1)reject(Error("No video was recorded."));else resolve(blob)}};
 const stop=(err?:Error)=>{if(err)failure=err;cancelAnimationFrame(frame);if(recorder.state!=="inactive"){try{recorder.stop()}catch(e){complete(err??Error("Recorder stopped unexpectedly."))}}else complete(err??undefined)};
 const onAbort=()=>stop(Error("Export cancelled."));const onVisibility=()=>{if(document.visibilityState!=="visible")stop(Error("Export stopped because the tab was hidden."))};
 recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};recorder.onerror=()=>stop(Error("Video encoder failed."));recorder.onstop=()=>complete(failure??undefined);
 const tick=(now:number)=>{if(!t0)t0=now;const t=Math.min(seconds,(now-t0)/1000);try{draw(t);progress(t/seconds)}catch(e){stop(e instanceof Error?e:Error("Video rendering failed."));return}if(t>=seconds){stop();return}frame=requestAnimationFrame(tick)};
 signal.addEventListener("abort",onAbort,{once:true});document.addEventListener("visibilitychange",onVisibility);try{recorder.start(250);frame=requestAnimationFrame(tick)}catch(e){complete(e instanceof Error?e:Error("Video recording failed."))}
 });
}
async function loadSvg(doc:SVGSVGElement,signal:AbortSignal){const url=URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(doc)],{type:"image/svg+xml"}));try{const img=new Image();img.src=url;await img.decode();if(signal.aborted)throw Error("Export cancelled.");return img}finally{URL.revokeObjectURL(url)}}
export async function recordMotion(markup:string,design:Design,signal:AbortSignal,progress:(v:string)=>void){
 if(!videoSupport())throw Error("Video export is unavailable in this browser.");
 const layers=design.layers.filter(l=>!l.hidden);if(!layers.length)throw Error("Add a layer first.");if(layers.length>40)throw Error("Motion export supports up to 40 visible layers per page.");
 const xml=new DOMParser().parseFromString(markup,"image/svg+xml"),root=xml.documentElement as unknown as SVGSVGElement;
 if(root.localName!=="svg")throw Error("Could not prepare artwork.");
 const {width,height}=videoDimensions(design.width,design.height);const sx=width/design.width,sy=height/design.height;
 const prepared:{layer:Layer;bitmap:HTMLCanvasElement}[]=[];
 for(let i=0;i<layers.length;i++){
  if(signal.aborted)throw Error("Export cancelled.");const l=layers[i];progress("Preparing layer "+(i+1)+" of "+layers.length+"…");
  const el=Array.from(root.children).find(n=>n.getAttribute("data-motion-layer")===l.id);if(!el)throw Error("A layer could not be exported.");
  const single=document.createElementNS(svgNS,"svg");single.setAttribute("xmlns",svgNS);single.setAttribute("width",String(width));single.setAttribute("height",String(height));single.setAttribute("viewBox","0 0 "+design.width+" "+design.height);single.setAttribute("preserveAspectRatio","none");
  for(const style of Array.from(root.children).filter(n=>n.localName==="style"))single.append(document.importNode(style,true));
  const group=document.importNode(el,true);group.removeAttribute("transform");group.removeAttribute("opacity");single.append(group);
  const img=await loadSvg(single,signal),bitmap=document.createElement("canvas");bitmap.width=width;bitmap.height=height;const ctx=bitmap.getContext("2d");if(!ctx)throw Error("Canvas is unavailable.");ctx.drawImage(img,0,0,width,height);prepared.push({layer:l,bitmap});
 }
 const canvas=document.createElement("canvas");canvas.width=width;canvas.height=height;const ctx=canvas.getContext("2d",{alpha:false});if(!ctx)throw Error("Canvas is unavailable.");
 try{return await recordCanvas(canvas,durationOf(design),time=>{ctx.globalAlpha=1;ctx.fillStyle=design.background;ctx.fillRect(0,0,width,height);for(const {layer:l,bitmap} of prepared){const p=layerPose(l,time,design);if(p.alpha<=0)continue;ctx.save();ctx.scale(sx,sy);ctx.globalAlpha=p.alpha;ctx.translate(p.x+l.x+l.w/2,p.y+l.y+l.h/2);ctx.rotate(p.rotation*Math.PI/180);ctx.scale(p.scale,p.scale);ctx.translate(-l.x-l.w/2,-l.y-l.h/2);ctx.drawImage(bitmap,0,0,design.width,design.height);ctx.restore()}},signal,p=>progress("Recording animation "+Math.round(p*100)+"%…"))}finally{for(const a of prepared){a.bitmap.width=1;a.bitmap.height=1}}
}
export function saveVideo(blob:Blob,name:string){const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=name+(blob.type.includes("mp4")?".mp4":".webm");a.click();setTimeout(()=>URL.revokeObjectURL(url),3000)}
