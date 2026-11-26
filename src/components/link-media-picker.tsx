"use client";
import {useEffect,useRef,useState} from "react";
type PreviewImage={mime:string;name:string;data:string;width?:number;height?:number};
type Preview={title:string;description:string;images:PreviewImage[]};
function validImage(value:unknown):value is PreviewImage{
 if(!value||typeof value!=="object")return false;
 const img=value as Record<string,unknown>;
 return typeof img.data==="string"&&img.data.length<2_700_100&&typeof img.name==="string"&&img.name.length<100&&typeof img.mime==="string"&&["image/jpeg","image/png","image/webp"].includes(img.mime)&&img.data.startsWith("data:"+img.mime+";base64,")&&/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(img.data);
}
export default function LinkMediaPicker({brandId,suggestedUrl,onFile,disabled=false}:{brandId:string;suggestedUrl?:string;onFile:(file:File)=>void|Promise<void>;disabled?:boolean}){
 const [override,setOverride]=useState<string|null>(null),[preview,setPreview]=useState<{url:string;value:Preview}|null>(null),[status,setStatus]=useState(""),[busy,setBusy]=useState(false),[index,setIndex]=useState(0);
 const url=override??suggestedUrl??"";
 const controller=useRef<AbortController|null>(null),handler=useRef(onFile),blocked=useRef(disabled);
 useEffect(()=>{handler.current=onFile;blocked.current=disabled;},[onFile,disabled]);
 useEffect(()=>()=>controller.current?.abort(),[]);
 async function load(){
  if(controller.current||disabled||busy||!url.trim())return;
  const ctl=new AbortController();controller.current=ctl;setBusy(true);setPreview(null);setIndex(0);setStatus("Reading public link…");
  try{
   const response=await fetch("/api/link-media",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({brandId,url:url.trim()}),signal:ctl.signal});
   const data=await response.json();if(!response.ok)throw Error(data.error||"Link unavailable.");
   if(ctl.signal.aborted)return;
   const images:PreviewImage[]=(Array.isArray(data.images)?data.images:[data.image]).filter(validImage).slice(0,3);
   setPreview({url,value:{title:String(data.title??"").slice(0,180),description:String(data.description??"").slice(0,400),images}});
   setStatus(images.length?images.length+" suggested image"+(images.length===1?"":"s")+". Choose one to attach.":"No supported preview image found. You can still share the link.");
  }catch(e){if(!ctl.signal.aborted)setStatus(e instanceof Error?e.message:"Link unavailable.");}
  finally{if(controller.current===ctl){controller.current=null;if(!ctl.signal.aborted)setBusy(false);}}
 }
 const current=preview?.url===url?preview.value:null;
 const image=current?.images[index];
 async function attach(){
  if(!image||disabled||busy||blocked.current)return;
  if(!window.confirm("Use this image in your post? Confirm you have permission to reuse it."))return;
  setBusy(true);
  try{
   const bytes=Uint8Array.from(atob(image.data.split(",")[1]),c=>c.charCodeAt(0));
   await handler.current(new File([bytes],image.name,{type:image.mime}));
   setStatus("Check the editor for the upload result.");
  }catch{setStatus("Could not import the selected image.");}finally{setBusy(false);}
 }
 return <div className="space-y-2 rounded-md border border-current/15 p-2"><label className="block text-xs font-semibold">Import from link<input aria-label="Website or direct image URL" type="url" value={url} disabled={disabled||busy} onChange={e=>{setOverride(e.target.value);setPreview(null);setStatus("");setIndex(0);}} placeholder="https://…" className="mt-1 block w-full rounded border px-2 py-2 text-xs"/></label><button type="button" disabled={disabled||busy||!url.trim()} className="rounded border px-3 py-2 text-xs" onClick={()=>void load()}>Find images</button>
 {current&&<div className="space-y-2 text-xs"><strong>{current.title}</strong><p>{current.description}</p>{image&&<><img src={image.data} alt={"Suggested image "+(index+1)+" from the supplied link"} className="max-h-32 max-w-full rounded object-contain"/><div className="flex items-center gap-2"><button type="button" aria-label="Previous image" disabled={busy||index===0} onClick={()=>setIndex(i=>Math.max(0,i-1))}>‹</button><span>{index+1} / {current.images.length}</span><button type="button" aria-label="Next image" disabled={busy||index>=current.images.length-1} onClick={()=>setIndex(i=>Math.min(current.images.length-1,i+1))}>›</button><button type="button" disabled={disabled||busy} className="rounded bg-[#0F52BA] px-3 py-2 text-white" onClick={()=>void attach()}>Attach image</button></div></>}</div>}
 {status&&<p role="status" className="text-xs">{status}</p>}</div>;
}
