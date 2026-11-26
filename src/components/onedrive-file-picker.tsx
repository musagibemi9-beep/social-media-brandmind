"use client";
import MediaSourceIcon from "./media-source-icon";
import {useEffect,useRef,useState} from "react";
import {authorizeOneDrive,oneDriveList,oneDriveDownload,type OneDriveItem} from "@/lib/integrations/onedrive-browser";
export type OneDriveConfig={clientId:string};
export default function OneDriveFilePicker({config,types,maxBytes,onFile,disabled=false,className}:{config:OneDriveConfig;types:readonly string[];maxBytes:number;onFile:(file:File)=>void|Promise<void>;disabled?:boolean;className?:string}){
 const [connected,setConnected]=useState(false),[busy,setBusy]=useState(false),[status,setStatus]=useState(""),[items,setItems]=useState<OneDriveItem[]>([]),[path,setPath]=useState<{id:string;name:string}[]>([]),[next,setNext]=useState<string|null>(null);
 const token=useRef<string|null>(null),abort=useRef<AbortController|null>(null),mounted=useRef(false),handler=useRef(onFile),blocked=useRef(disabled);
 useEffect(()=>{handler.current=onFile;blocked.current=disabled;},[onFile,disabled]);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;abort.current?.abort();token.current=null;};},[]);
 function reset(){abort.current?.abort();token.current=null;setConnected(false);setItems([]);setPath([]);setNext(null);setStatus("Disconnected locally.");setBusy(false);}
 async function run(task:(signal:AbortSignal)=>Promise<void>,limit=30000){
  if(abort.current||blocked.current)return;
  const ctl=new AbortController();abort.current=ctl;setBusy(true);const timer=window.setTimeout(()=>ctl.abort(),limit);
  try{await task(ctl.signal);}catch(e){if(mounted.current&&!ctl.signal.aborted)setStatus(e instanceof Error?e.message:"OneDrive unavailable.");else if(mounted.current&&abort.current===ctl)setStatus("Request cancelled or timed out.");}
  finally{clearTimeout(timer);if(abort.current===ctl){abort.current=null;if(mounted.current)setBusy(false);}}
 }
 async function browse(nextPath:{id:string;name:string}[],page:string|null,signal:AbortSignal){
  if(!token.current)throw Error("Connect OneDrive first.");
  const data=await oneDriveList(token.current,nextPath.at(-1)?.id??null,page,signal);
  if(!mounted.current||signal.aborted)return;
  setItems(data.items);setPath(nextPath);setNext(data.next);setStatus(data.items.length?"Select a file or folder.":"No items in this folder.");
 }
 function connect(){if(!window.confirm("Connect OneDrive for this editor session? Microsoft Files.Read permits reading files in your own drive. ARSTARCOM will browse folders you open and import only files you select. No write access or ongoing sync."))return;
  void run(async signal=>{const access=await authorizeOneDrive(config.clientId,signal);if(!mounted.current||signal.aborted)return;token.current=access;setConnected(true);await browse([],null,signal);},150000);
 }
 function choose(item:OneDriveItem){if(item.folder){void run(signal=>browse([...path,{id:item.id,name:item.name}],null,signal));return;}
  void run(async signal=>{if(!token.current)throw Error("Reconnect OneDrive.");const file=await oneDriveDownload(token.current,item.id,types,maxBytes,signal);if(!mounted.current||signal.aborted)return;if(blocked.current)throw Error("Editor is busy.");await handler.current(file);if(mounted.current)setStatus("File handed to the editor. Check editor status.");});
 }
 return <section className="space-y-2"><button type="button" className={"ar-media-provider-button "+(className??"rounded-md border px-3 py-2 text-sm font-semibold")} disabled={disabled||busy} onClick={connected?reset:connect} title={connected?"Disconnect OneDrive":"Connect OneDrive"} aria-label={connected?"Disconnect OneDrive":"Connect OneDrive"}><MediaSourceIcon name="onedrive" size={22}/><span>{connected?"Disconnect":"OneDrive"}</span></button>
 {connected&&<div className="space-y-2 rounded-md border border-current/20 p-2"><p className="text-xs break-all">OneDrive / {path.map(x=>x.name).join(" / ")}</p><div className="flex gap-2">{path.length>0&&<button type="button" disabled={busy||disabled} onClick={()=>void run(signal=>browse(path.slice(0,-1),null,signal))}>Back</button>}<button type="button" disabled={busy||disabled} onClick={()=>void run(signal=>browse(path,null,signal))}>Refresh</button></div><div className="max-h-60 overflow-y-auto">{items.filter(item=>item.folder||(item.file?.mimeType&&types.includes(item.file.mimeType))).map(item=><button type="button" key={item.id} disabled={busy||disabled||(!item.folder&&item.size>maxBytes)} onClick={()=>choose(item)} className="block w-full break-all border-t border-current/10 p-2 text-left text-xs">{item.folder?"Folder: ":"File: "}{item.name}</button>)}</div>{next&&<button type="button" disabled={busy||disabled} onClick={()=>void run(signal=>browse(path,next,signal))}>Next page</button>}</div>}
 {status&&<p role="status" className="text-xs">{status}</p>}{busy&&<p role="status" className="text-xs">Working with OneDrive…</p>}</section>;
}
