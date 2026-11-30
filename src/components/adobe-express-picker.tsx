"use client";
import {useEffect,useRef,useState} from "react";
import MediaSourceIcon from "./media-source-icon";
import SafeImage from "./safe-image";
import {decodeAdobeImage} from "@/lib/integrations/adobe-export";
import {buildAdobeCreateArgs,buildAdobeInitParams,formatAdobeDiagnostic,type AdobeExpressConfig} from "@/lib/integrations/adobe-express-sdk";
export type {AdobeExpressConfig};
type PublishParams={asset?:unknown[];exportButtonId?:string};
type Sdk={editor:{create:(doc:object,app:object,exports:object[],container?:object)=>unknown}};
type AdobeWindow=Window&{CCEverywhere?:{initialize:(host:object,config?:object,authOption?:object)=>Promise<Sdk>}};
const SDK_URL="https://cc-embed.adobe.com/sdk/v4/CCEverywhere.js";
let initializing:Promise<Sdk>|null=null;
let initializedSdk:Sdk|null=null;
let initializedKey="";
let activeSession=false;
let reloadRequired=false;
let sdkStage="SDK script";
function timed<T>(promise:Promise<T>,ms:number,code:string):Promise<T>{return new Promise((resolve,reject)=>{const timer=window.setTimeout(()=>reject({code}),ms);promise.then(value=>{clearTimeout(timer);resolve(value);},error=>{clearTimeout(timer);reject(error);});});}
function currentHostname(){return typeof window!=="undefined"?window.location.hostname:undefined;}
function loadSDK(config:AdobeExpressConfig):Promise<Sdk>{
 if(reloadRequired)return Promise.reject({code:"RELOAD_REQUIRED"});
 if(initializedSdk){
  if(initializedKey!==config.clientId)return Promise.reject({code:"RELOAD_REQUIRED"});
  return Promise.resolve(initializedSdk);
 }
 if(initializing){
  if(initializedKey!==config.clientId)return Promise.reject({code:"RELOAD_REQUIRED"});
  return initializing;
 }
 initializedKey=config.clientId;sdkStage="SDK script";
 initializing=(async()=>{
  const w=window as AdobeWindow;
  if(!w.CCEverywhere)await new Promise<void>((resolve,reject)=>{
   const existing=document.querySelector<HTMLScriptElement>(`script[src="${SDK_URL}"]`);
   if(existing){
    const timeout=window.setTimeout(()=>{reloadRequired=true;reject({code:"SDK_SCRIPT_TIMEOUT"});},25000);
    existing.addEventListener("load",()=>{clearTimeout(timeout);resolve();},{once:true});
    existing.addEventListener("error",()=>{clearTimeout(timeout);reject({code:"SDK_SCRIPT_LOAD_FAILED"});},{once:true});
    return;
   }
   const script=document.createElement("script");script.src=SDK_URL;script.async=true;
   const timeout=window.setTimeout(()=>{script.remove();reloadRequired=true;reject({code:"SDK_SCRIPT_TIMEOUT"});},25000);
   script.onload=()=>{clearTimeout(timeout);resolve();};script.onerror=()=>{clearTimeout(timeout);script.remove();reject({code:"SDK_SCRIPT_LOAD_FAILED"});};document.head.appendChild(script);
  });
  if(!w.CCEverywhere)throw {code:"SDK_GLOBAL_MISSING"};
  sdkStage="SDK initialization";
  const init=buildAdobeInitParams(config);
  const sdk=await timed(w.CCEverywhere.initialize(init.hostInfo,init.configParams,init.authOption),30000,"SDK_INITIALIZATION_TIMEOUT").catch(error=>{reloadRequired=true;throw error;});
  if(typeof sdk?.editor?.create!=="function")throw Error("Adobe Express editor is unavailable.");
  initializedSdk=sdk;
  return sdk;
 })().catch(error=>{initializing=null;if(!initializedSdk)initializedKey="";throw error;});
 return initializing;
}
export default function AdobeExpressPicker({config,maxBytes,onFile,disabled=false}:{config:AdobeExpressConfig;maxBytes:number;onFile:(file:File)=>void|Promise<void>;disabled?:boolean}){
 const [busy,setBusy]=useState(false),[status,setStatus]=useState(""),[file,setFile]=useState<File|null>(null),[preview,setPreview]=useState("");
 const mounted=useRef(false),session=useRef(0),running=useRef(false),latest=useRef({onFile,disabled,maxBytes});
 useEffect(()=>{latest.current={onFile,disabled,maxBytes};},[onFile,disabled,maxBytes]);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;session.current++;running.current=false;};},[]);
 useEffect(()=>{if(!file)return;const url=URL.createObjectURL(file);queueMicrotask(()=>setPreview(url));return()=>{URL.revokeObjectURL(url);setPreview("");};},[file]);
 async function openEditor(){
  if(running.current||activeSession||latest.current.disabled)return;
  if(reloadRequired){setStatus("Refresh this page before opening Adobe Express again.");return;}
  running.current=true;activeSession=true;const id=++session.current;
  setBusy(true);setStatus("Loading Adobe SDK…");
  const valid=()=>mounted.current&&session.current===id;
  let finished=false;let launchTimer:number|undefined;
  const finish=(message:string)=>{if(finished)return;finished=true;if(launchTimer!==undefined)clearTimeout(launchTimer);activeSession=false;running.current=false;if(valid()){setBusy(false);setStatus(message);}};
  try{
   const sdk=await loadSDK(config);
   if(!valid()){finish("");return;}
   sdkStage="editor";
   setStatus("SDK ready. Starting Adobe editor…");
   const callbacks={
    onLoadInit:()=>{if(valid()&&!finished)setStatus("Adobe editor loading…");},
    onLoadStart:()=>{if(valid()&&!finished)setStatus("Waiting for Adobe editor…");},
    onLoad:()=>{if(launchTimer!==undefined)clearTimeout(launchTimer);if(valid()&&!finished)setStatus("Adobe editor opened.");},
    onCancel:()=>finish("Editor closed."),
    onError:(error:unknown)=>{finish(formatAdobeDiagnostic(error,"editor",currentHostname()));},
    onPublish:async(_intent:unknown,params:PublishParams):Promise<{status:"SUCCESS"|"DENIED"}>=>{
     if(finished||!valid()||latest.current.disabled||params.exportButtonId!=="return-image")return {status:"DENIED"};
     try{
      if(!Array.isArray(params.asset)||params.asset.length!==1)throw Error("Export one image at a time.");
      const decoded=decodeAdobeImage(params.asset[0],latest.current.maxBytes);
      const output=new File([decoded.bytes],decoded.name,{type:decoded.type});
      const bitmap=await createImageBitmap(output);
      try{if(!bitmap.width||!bitmap.height||bitmap.width*bitmap.height>36_000_000)throw Error("Choose an image under 36 megapixels.");}finally{bitmap.close();}
      if(!valid()||finished||latest.current.disabled)return {status:"DENIED"};
      setFile(output);finish("Design received. Review it before adding to your studio.");return {status:"SUCCESS"};
     }catch(error){if(valid())setStatus(error instanceof Error?error.message:"Adobe export could not be read.");return {status:"DENIED"};}
    }
   };
   const args=buildAdobeCreateArgs(callbacks);
   launchTimer=window.setTimeout(()=>{finish(formatAdobeDiagnostic({code:"TARGET_LOAD_TIMED_OUT"},"editor",currentHostname()));},65000);
   await Promise.resolve(sdk.editor.create(args.docConfig,args.appConfig,args.exportConfig,args.containerConfig));
  }catch(error){finish(formatAdobeDiagnostic(error,sdkStage,currentHostname())+(reloadRequired?" Refresh before trying again.":""));}
 }
 async function attach(){
  if(!file||latest.current.disabled||busy)return;setBusy(true);
  try{await latest.current.onFile(file);if(mounted.current){setFile(null);setStatus("Design handed to the studio. Check the studio import status.");}}
  catch{if(mounted.current)setStatus("Could not hand the design to the studio.");}
  finally{if(mounted.current)setBusy(false);}
 }
 return <section className="min-w-0 self-start">
 <button type="button" className="ar-media-provider-button" disabled={disabled||busy} onClick={()=>void openEditor()}><MediaSourceIcon name="adobe" size={22}/><span>{busy?"Opening…":"Adobe Express"}</span></button>
 {file&&<div className="mt-2 space-y-2 rounded-md border p-2"><SafeImage src={preview||""} alt="Exported design preview" className="max-h-32 w-full object-contain"/><p className="break-words text-xs">{file.name}</p><button type="button" className="rounded-md bg-[#0F52BA] px-2 py-2 text-xs text-white" disabled={disabled||busy} onClick={()=>void attach()}>Add to studio</button><button type="button" className="ml-2 text-xs underline" disabled={busy} onClick={()=>setFile(null)}>Discard</button></div>}
 {status&&<p role="status" className="mt-1 break-words text-xs">{status}</p>}
 </section>;
}
