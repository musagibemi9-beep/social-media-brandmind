"use client";
import {useEffect,useRef,useState} from "react";
import MediaSourceIcon from "./media-source-icon";
import {decodeAdobeImage} from "@/lib/integrations/adobe-export";
export type AdobeExpressConfig={clientId:string;appName:string};
type PublishParams={asset?:unknown[];exportButtonId?:string};
type Sdk={editor:{create:(doc:object,app:object,exports:object[],container?:object)=>unknown}};
type AdobeWindow=Window&{CCEverywhere?:{initialize:(host:object,config?:object)=>Promise<Sdk>}};
const SDK_URL="https://cc-embed.adobe.com/sdk/v4/CCEverywhere.js";
let initializing:Promise<Sdk>|null=null;
let initializedKey="";
let activeSession=false;
let reloadRequired=false;
let sdkStage="SDK script";
function timed<T>(promise:Promise<T>,ms:number,code:string):Promise<T>{return new Promise((resolve,reject)=>{const timer=window.setTimeout(()=>reject({code}),ms);promise.then(value=>{clearTimeout(timer);resolve(value);},error=>{clearTimeout(timer);reject(error);});});}
function diagnostic(error:unknown,stage:string){
 const e=error&&typeof error==="object"?error as Record<string,unknown>:{};
 const knownCodes=/\b(?:INVALID_PARAMETERS|INVALID_PUBLISH_FILE_TYPE|INVALID_DOWNLOAD_ALL_EXPORT_OPTION|TARGET_LOAD_TIMED_OUT|TARGET_LOAD_ERROR|TARGET_LOAD_FAILED|ACTION_LAUNCH_ERROR|WORKFLOW_ALREADY_IN_PROGRESS|SDK_NOT_INITIALIZED|SDK_INITIALIZATION_IN_PROGRESS|INVALID_SIZE_VALUE|INVALID_ASPECT_RATIO_VALUE)\b/;
 const code=[e.code,e.errorCode,e.name,typeof error==="string"?error:null].find(v=>typeof v==="string"&&/^[A-Z][A-Z0-9_]{2,79}$/.test(v))??(typeof e.message==="string"?e.message.match(knownCodes)?.[0]:undefined);
 const numeric=[e.status,e.statusCode,e.code].find(v=>typeof v==="number"&&Number.isInteger(v)&&v>=100&&v<=599);
 return "Adobe Express "+stage+" failed. "+(code?"SDK code: "+code+". ":numeric?"HTTP "+numeric+". ":"No SDK error code returned. ")+"Check Adobe development access and the authorized domain.";
}
function loadSDK(config:AdobeExpressConfig):Promise<Sdk>{
 if(reloadRequired)return Promise.reject({code:"RELOAD_REQUIRED"});
 if(initializing){if(initializedKey!==config.clientId)return Promise.reject(Error("Reload the page to open Adobe Express."));return initializing;}
 initializedKey=config.clientId;sdkStage="SDK script";
 initializing=(async()=>{
  const w=window as AdobeWindow;
  if(!w.CCEverywhere)await new Promise<void>((resolve,reject)=>{
   const script=document.createElement("script");script.src=SDK_URL;script.async=true;
   const timeout=window.setTimeout(()=>{script.remove();reloadRequired=true;reject({code:"SDK_SCRIPT_TIMEOUT"});},25000);
   script.onload=()=>{clearTimeout(timeout);resolve();};script.onerror=()=>{clearTimeout(timeout);script.remove();reject({code:"SDK_SCRIPT_LOAD_FAILED"});};document.head.appendChild(script);
  });
  if(!w.CCEverywhere)throw {code:"SDK_GLOBAL_MISSING"};
  sdkStage="SDK initialization";
  const sdk=await timed(w.CCEverywhere.initialize({clientId:config.clientId,appName:config.appName,appVersion:{major:1,minor:0},platformCategory:"web"},{loginMode:"delayed"}),30000,"SDK_INITIALIZATION_TIMEOUT").catch(error=>{reloadRequired=true;throw error;});
  if(typeof sdk?.editor?.create!=="function")throw Error("Adobe Express editor is unavailable.");
  return sdk;
 })().catch(error=>{initializing=null;initializedKey="";throw error;});
 return initializing;
}
export default function AdobeExpressPicker({config,maxBytes,onFile,disabled=false}:{config:AdobeExpressConfig;maxBytes:number;onFile:(file:File)=>void|Promise<void>;disabled?:boolean}){
 const [busy,setBusy]=useState(false),[status,setStatus]=useState(""),[file,setFile]=useState<File|null>(null),[preview,setPreview]=useState("");
 const mounted=useRef(false),session=useRef(0),running=useRef(false),latest=useRef({onFile,disabled,maxBytes});
 useEffect(()=>{latest.current={onFile,disabled,maxBytes};},[onFile,disabled,maxBytes]);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;session.current++;};},[]);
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
   setStatus("SDK ready. Starting Adobe editor…");
   const callbacks={
    onLoadInit:()=>{if(valid()&&!finished)setStatus("Adobe editor loading…");},
    onLoadStart:()=>{if(valid()&&!finished)setStatus("Waiting for Adobe editor…");},
    onLoad:()=>{if(launchTimer!==undefined)clearTimeout(launchTimer);if(valid()&&!finished)setStatus("Adobe editor opened.");},
    onCancel:()=>finish("Editor closed."),
    onError:(error:unknown)=>{reloadRequired=true;finish(diagnostic(error,"editor")+" Refresh before trying again.");},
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
   launchTimer=window.setTimeout(()=>{reloadRequired=true;finish("Adobe editor did not finish loading (TARGET_LOAD_TIMED_OUT). Refresh the page and check Adobe access or browser hardware acceleration.");},65000);
   await Promise.resolve(sdk.editor.create({canvasSize:{width:1080,height:1080,unit:"px"}},{callbacks,allowedFileTypes:["image/png"]},[{id:"download",label:"Download",action:{target:"download"},style:{uiType:"button"}},{id:"return-image",label:"Return to ARSTARCOM",action:{target:"publish"},style:{uiType:"button"}}],{loadTimeout:60000}));
  }catch(error){finish(diagnostic(error,sdkStage)+(reloadRequired?" Refresh before trying again.":""));}
 }
 async function attach(){
  if(!file||latest.current.disabled||busy)return;setBusy(true);
  try{await latest.current.onFile(file);if(mounted.current){setFile(null);setStatus("Design handed to the studio. Check the studio import status.");}}
  catch{if(mounted.current)setStatus("Could not hand the design to the studio.");}
  finally{if(mounted.current)setBusy(false);}
 }
 return <section className="min-w-0 self-start">
 <button type="button" className="ar-media-provider-button" disabled={disabled||busy} onClick={()=>void openEditor()}><MediaSourceIcon name="adobe" size={22}/><span>{busy?"Opening…":"Adobe Express"}</span></button>
 {file&&<div className="mt-2 space-y-2 rounded-md border p-2"><img src={preview||undefined} alt="Exported design preview" className="max-h-32 w-full object-contain"/><p className="break-words text-xs">{file.name}</p><button type="button" className="rounded-md bg-[#0F52BA] px-2 py-2 text-xs text-white" disabled={disabled||busy} onClick={()=>void attach()}>Add to studio</button><button type="button" className="ml-2 text-xs underline" disabled={busy} onClick={()=>setFile(null)}>Discard</button></div>}
 {status&&<p role="status" className="mt-1 break-words text-xs">{status}</p>}
 </section>;
}
