"use client";
import MediaSourceIcon from "./media-source-icon";
import {useEffect,useRef,useState} from "react";
export type DropboxPickerConfig={appKey:string};
type Chosen={name?:string;link?:string;bytes?:number};
type DropboxSDK={choose:(options:{success:(files:Chosen[])=>void;cancel:()=>void;linkType:"direct";multiselect:false;folderselect:false;extensions:string[]})=>void;isBrowserSupported:()=>boolean};
const mimeByExtension:Record<string,string>={jpg:"image/jpeg",jpeg:"image/jpeg",png:"image/png",webp:"image/webp",mp4:"video/mp4",mov:"video/quicktime",webm:"video/webm"};
let sdkLoad:Promise<DropboxSDK>|null=null;
let loadedKey:string|null=null;
function sdk(key:string){
 if(sdkLoad){if(loadedKey!==key)return Promise.reject(Error("Picker configuration changed. Reload the page."));return sdkLoad;}
 loadedKey=key;
 sdkLoad=new Promise<DropboxSDK>((resolve,reject)=>{
  const node=document.createElement("script");node.id="dropboxjs";node.src="https://www.dropbox.com/static/api/2/dropins.js";node.async=true;node.dataset.appKey=key;
  const timer=window.setTimeout(()=>{node.remove();reject(Error("Dropbox timed out."));},15000);
  node.onerror=()=>{clearTimeout(timer);node.remove();reject(Error("Dropbox unavailable."));};
  node.onload=()=>{clearTimeout(timer);const api=(window as Window&{Dropbox?:DropboxSDK}).Dropbox;if(api)resolve(api);else{node.remove();reject(Error("Dropbox unavailable."));}};
  document.head.appendChild(node);
 });
 sdkLoad.catch(()=>{sdkLoad=null;loadedKey=null;});
 return sdkLoad;
}
function allowedLink(value:string){const u=new URL(value);return u.protocol==="https:"&&!u.username&&!u.password&&!u.port&&(u.hostname==="dl.dropboxusercontent.com"||u.hostname==="dl.dropbox.com");}
async function receive(file:Chosen,types:readonly string[],maxBytes:number,signal:AbortSignal){
 if(!file.link||!allowedLink(file.link)||!file.name)throw Error("Invalid selection.");
 const ext=file.name.split(".").pop()?.toLowerCase()??"",type=mimeByExtension[ext];
 if(!type||!types.includes(type)||typeof file.bytes!=="number"||!Number.isSafeInteger(file.bytes)||file.bytes<1||file.bytes>maxBytes)throw Error("Unsupported file or size.");
 // Browser-only transfer. Never proxy a provider URL through our server.
 const response=await fetch(file.link,{signal,credentials:"omit",referrerPolicy:"no-referrer",redirect:"error",cache:"no-store"});
 if(!response.ok||!response.body)throw Error("Download unavailable.");
 const reader=response.body.getReader(),parts:Uint8Array<ArrayBuffer>[]=[];let total=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>maxBytes){await reader.cancel();throw Error("File too large.");}parts.push(new Uint8Array(value));}}finally{reader.releaseLock();}
 if(total!==file.bytes)throw Error("File changed.");
 return new File(parts,file.name.replace(/[\\/\u0000-\u001f]/g,"_").slice(0,180),{type});
}
export default function DropboxFilePicker({config,types,maxBytes,onFile,disabled=false,className}:{config:DropboxPickerConfig;types:readonly string[];maxBytes:number;onFile:(file:File)=>void|Promise<void>;disabled?:boolean;className?:string}){
 const [ready,setReady]=useState(false),[busy,setBusy]=useState(false),[status,setStatus]=useState("");
 const mounted=useRef(false),active=useRef(false),api=useRef<DropboxSDK|null>(null),abort=useRef<AbortController|null>(null),handler=useRef(onFile),blocked=useRef(disabled);
 useEffect(()=>{handler.current=onFile;blocked.current=disabled;},[onFile,disabled]);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;active.current=false;abort.current?.abort();};},[]);
 function finish(message:string){active.current=false;abort.current=null;if(mounted.current){setStatus(message);setBusy(false);}}
 async function prepare(){setBusy(true);try{api.current=await sdk(config.appKey);if(mounted.current){if(!api.current.isBrowserSupported())throw Error("Browser unsupported.");setReady(true);setStatus("Ready to select a file.");}}catch{if(mounted.current)setStatus("Dropbox is unavailable. Manual upload remains available.");}finally{if(mounted.current)setBusy(false);}}
 function choose(){
  if(!api.current||busy||disabled||active.current)return;
  active.current=true;setBusy(true);setStatus("Choose a file in Dropbox.");
  try{api.current.choose({linkType:"direct",multiselect:false,folderselect:false,extensions:Object.entries(mimeByExtension).filter(([,type])=>types.includes(type)).map(([ext])=>"."+ext),cancel:()=>finish("No file selected."),success:async files=>{
   if(!mounted.current||!active.current)return;
   if(!files[0]){finish("No file selected.");return;}
   const controller=new AbortController();abort.current=controller;const timer=window.setTimeout(()=>controller.abort(),30000);
   setStatus("Importing selected file…");
   try{const file=await receive(files[0],types,maxBytes,controller.signal);if(!mounted.current||controller.signal.aborted)return;if(blocked.current){finish("Editor is busy. Select the file again.");return;}await handler.current(file);finish("File handed to the editor. Check the editor status.");}catch{finish("Direct download unavailable. Download from Dropbox and upload manually.");}finally{clearTimeout(timer);}
  }});}catch{finish("Dropbox chooser could not open.");}
 }
 return <div><button type="button" className={"ar-media-provider-button "+(className??"rounded-md border px-3 py-2 text-sm font-semibold")} disabled={disabled||busy} onClick={()=>ready?choose():void prepare()} title={ready?"Select file from Dropbox":"Connect Dropbox"} aria-label={ready?"Select file from Dropbox":"Connect Dropbox"}><MediaSourceIcon name="dropbox" size={22}/><span>{busy?"…":"Dropbox"}</span></button>{status&&<p role="status" className="mt-1 text-xs">{status}</p>}</div>;
}
