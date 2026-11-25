"use client";
import {useEffect,useRef,useState} from "react";
type Preview={title:string;description:string;image:{mime:string;name:string;data:string}|null};
export default function LinkMediaPicker({brandId,suggestedUrl,onFile,disabled=false}:{brandId:string;suggestedUrl?:string;onFile:(file:File)=>void|Promise<void>;disabled?:boolean}){
 const [override,setOverride]=useState<string|null>(null),[preview,setPreview]=useState<{url:string;value:Preview}|null>(null),[status,setStatus]=useState(""),[busy,setBusy]=useState(false);
 const url=override??suggestedUrl??"";
 const controller=useRef<AbortController|null>(null),handler=useRef(onFile),blocked=useRef(disabled);
 useEffect(()=>{handler.current=onFile;blocked.current=disabled;},[onFile,disabled]);
 useEffect(()=>()=>controller.current?.abort(),[]);
 async function load(){
  if(controller.current||disabled||!url.trim())return;
  const ctl=new AbortController();controller.current=ctl;setBusy(true);setPreview(null);setStatus("Reading public link…");
  try{
   const response=await fetch("/api/link-media",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({brandId,url:url.trim()}),signal:ctl.signal});
   const data=await response.json();if(!response.ok)throw Error(data.error||"Link unavailable.");
   if(ctl.signal.aborted)return;
   const image=data.image&&typeof data.image.data==="string"&&/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(data.image.data)&&data.image.data.length<2_700_100?data.image:null;
   setPreview({url,value:{title:String(data.title??""),description:String(data.description??""),image}});
   setStatus(image?"Select the image to attach it to your post.":"No supported preview image was found. You can still share the link.");
  }catch(e){if(!ctl.signal.aborted)setStatus(e instanceof Error?e.message:"Link unavailable.");}
  finally{if(controller.current===ctl){controller.current=null;if(!ctl.signal.aborted)setBusy(false);}}
 }
 async function attach(){
  const image=preview?.url===url?preview.value.image:null;if(!image||disabled||busy||blocked.current)return;
  if(!window.confirm("Use this image in your post? Confirm you have permission to reuse it."))return;
  setBusy(true);
  try{
   const bytes=Uint8Array.from(atob(image.data.split(",")[1]),c=>c.charCodeAt(0));
   const file=new File([bytes],image.name,{type:image.mime});await handler.current(file);
   setStatus("Check the editor for the upload result.");setPreview(null);
  }catch{setStatus("Could not import the selected image.");}finally{setBusy(false);}
 }
 return <div className="space-y-2 rounded-md border border-current/15 p-2"><label className="block text-xs font-semibold">Import from link<input aria-label="Website or direct image URL" type="url" value={url} disabled={disabled||busy} onChange={e=>{setOverride(e.target.value);setPreview(null);setStatus("");}} placeholder="https://…" className="mt-1 block w-full rounded border px-2 py-2 text-xs"/></label><button type="button" disabled={disabled||busy||!url.trim()} className="rounded border px-3 py-2 text-xs" onClick={()=>void load()}>Find image</button>
 {preview?.url===url&&<div className="space-y-2 text-xs"><strong>{preview.value.title}</strong><p>{preview.value.description}</p>{preview.value.image&&<><img src={preview.value.image.data} alt="Suggested image from the supplied link" className="max-h-40 max-w-full rounded object-contain"/><button type="button" disabled={disabled||busy} className="rounded bg-[#0F52BA] px-3 py-2 text-white" onClick={()=>void attach()}>Use this image</button></>}</div>}
 {status&&<p role="status" className="text-xs">{status}</p>}</div>;
}
