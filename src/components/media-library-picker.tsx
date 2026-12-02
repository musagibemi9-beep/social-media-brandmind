"use client";
import {useState,useRef,useEffect} from "react";
import SafeImage from "./safe-image";
import type {LibraryAsset} from "@/lib/media/library-assets";
export default function MediaLibraryPicker({brandId,types,maxBytes,onFile,onAsset,disabled=false}:{brandId:string;types:readonly string[];maxBytes:number;onFile:(file:File)=>void|Promise<void>;onAsset?:(asset:LibraryAsset)=>void;disabled?:boolean}){
 const [assets,setAssets]=useState<LibraryAsset[]|null>(null),[busy,setBusy]=useState(false),[status,setStatus]=useState(""),[query,setQuery]=useState(""),[kind,setKind]=useState("all");
 const filtered=(assets??[]).filter(a=>(kind==="all"||a.mime.startsWith(kind+"/"))&&a.name.toLowerCase().includes(query.trim().toLowerCase()));
 const operation=useRef<AbortController|null>(null),blocked=useRef(disabled);
 useEffect(()=>{blocked.current=disabled},[disabled]);useEffect(()=>()=>operation.current?.abort(),[]);
 async function load(){
  if(disabled||operation.current)return;
  const ctl=new AbortController();operation.current=ctl;setBusy(true);setStatus("");
  try{const r=await fetch("/api/media-library?brandId="+encodeURIComponent(brandId),{signal:ctl.signal,cache:"no-store"});const data=await r.json();if(!r.ok)throw Error(data.error??"Library unavailable.");if(!ctl.signal.aborted)setAssets((data.assets??[]).filter((a:LibraryAsset)=>types.includes(a.mime)).slice(0,40));}
  catch(e){if(!ctl.signal.aborted)setStatus(e instanceof Error?e.message:"Library unavailable.");}finally{if(operation.current===ctl){operation.current=null;if(!ctl.signal.aborted)setBusy(false);}}
 }
 async function choose(asset:LibraryAsset){
  if(disabled||operation.current||blocked.current)return;
  if(!window.confirm("Reuse this media in your current work? Confirm you have permission to reuse it."))return;
  if(onAsset){onAsset(asset);setStatus("Review the editor for the selected attachment.");return;}
  const ctl=new AbortController();operation.current=ctl;setBusy(true);
  try{const r=await fetch(asset.url,{signal:ctl.signal,credentials:"omit",redirect:"error"});if(!r.ok||!r.body)throw Error("Media unavailable.");if(Number(r.headers.get("content-length")??0)>maxBytes)throw Error("File exceeds the editor limit.");const reader=r.body.getReader();let total=0;const chunks:Uint8Array<ArrayBuffer>[]=[];while(true){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>maxBytes){await reader.cancel();throw Error("File exceeds the editor limit.");}chunks.push(new Uint8Array(value));}if(!ctl.signal.aborted&&!blocked.current){await onFile(new File(chunks,asset.name,{type:asset.mime}));setStatus("Check the editor for the import result.");}}
  catch(e){if(!ctl.signal.aborted)setStatus(e instanceof Error?e.message:"Import failed.");}finally{if(operation.current===ctl){operation.current=null;if(!ctl.signal.aborted)setBusy(false);}}
 }
 return <details className="ar-media-library"><summary>From media library</summary><button type="button" className="rounded border px-2 py-1 text-xs" disabled={disabled||busy} onClick={()=>void load()}>{assets?"Refresh":"Browse recent media"}</button>{assets&&<><div className="grid gap-1 mt-2"><input aria-label="Search recent media" placeholder="Search media" className="rounded border px-2 py-1 text-xs" maxLength={100} value={query} onChange={e=>setQuery(e.target.value)}/><select aria-label="Filter media type" className="rounded border px-2 py-1 text-xs" value={kind} onChange={e=>setKind(e.target.value)}><option value="all">All media</option><option value="image">Images</option>{types.some(t=>t.startsWith("video/"))&&<option value="video">Videos</option>}</select></div><p className="text-[11px]">{filtered.length} of {assets.length} recent brand assets</p>{filtered.length?<div className="ar-media-library-grid">{filtered.map(a=><button type="button" key={a.url} disabled={disabled||busy} title={a.name} onClick={()=>void choose(a)}>{a.mime.startsWith("image/")?<SafeImage src={a.url} alt="" loading="lazy" referrerPolicy="no-referrer"/>:<span className="text-xs">Video</span>}<small>{a.name}</small></button>)}</div>:<p className="text-xs">No matching recent media.</p>}</>}{status&&<p role="status" className="text-xs">{status}</p>}</details>;
}
