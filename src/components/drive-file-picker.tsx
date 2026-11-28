"use client";
import MediaSourceIcon from "./media-source-icon";
import {useEffect,useRef,useState} from "react";
export type DrivePickerConfig={clientId:string;apiKey:string;appId:string;persistent?:boolean};
type PickerDoc={id?:string;name?:string;mimeType?:string;resourceKey?:string};
type PickerResponse={action?:string;docs?:PickerDoc[]};
type TokenResponse={access_token?:string;error?:string;expires_in?:number|string;scope?:string};
type PickerInstance={setVisible:(visible:boolean)=>void};
type PickerBuilder={addView:(view:unknown)=>PickerBuilder;setOAuthToken:(token:string)=>PickerBuilder;setDeveloperKey:(key:string)=>PickerBuilder;setAppId:(id:string)=>PickerBuilder;setOrigin:(origin:string)=>PickerBuilder;setCallback:(callback:(data:PickerResponse)=>void)=>PickerBuilder;build:()=>PickerInstance};
type PickerWindow=Window&{
 gapi?:{load:(name:string,options:{callback:()=>void;onerror:()=>void;timeout:number;ontimeout:()=>void})=>void};
 google?:{accounts?:{oauth2?:{initTokenClient:(options:{client_id:string;scope:string;include_granted_scopes:boolean;callback:(response:TokenResponse)=>void;error_callback:()=>void})=>{requestAccessToken:(options:{prompt:string})=>void}}};picker?:{DocsView:new()=>{setMimeTypes:(types:string)=>unknown;setMode?:(mode:string)=>unknown};DocsViewMode?:{LIST:string};PickerBuilder:new()=>PickerBuilder;Action:{PICKED:string;CANCEL:string}}};
};
const SCOPE="https://www.googleapis.com/auth/drive.file";
const scriptLoads=new Map<string,Promise<void>>();
function loadScript(src:string):Promise<void>{
 const cached=scriptLoads.get(src);if(cached)return cached;
 const promise=new Promise<void>((resolve,reject)=>{
  const script=document.createElement("script");script.src=src;script.async=true;
  const timer=window.setTimeout(()=>{script.remove();reject(Error("Google service did not load."));},15000);
  script.onload=()=>{clearTimeout(timer);resolve();};script.onerror=()=>{clearTimeout(timer);script.remove();reject(Error("Google service is unavailable."));};document.head.appendChild(script);
 });scriptLoads.set(src,promise);promise.catch(()=>scriptLoads.delete(src));return promise;
}
let pickerLoading:Promise<void>|null=null;
function loadPicker(){
 if(pickerLoading)return pickerLoading;
 const w=window as PickerWindow;
 pickerLoading=Promise.all([loadScript("https://apis.google.com/js/api.js"),loadScript("https://accounts.google.com/gsi/client")]).then(()=>new Promise<void>((resolve,reject)=>{
  if(!w.gapi){reject(Error("Google Picker is unavailable."));return;}
  w.gapi.load("picker",{callback:resolve,onerror:()=>reject(Error("Google Picker failed to load.")),timeout:15000,ontimeout:()=>reject(Error("Google Picker timed out."))});
 }));pickerLoading.catch(()=>{pickerLoading=null;});return pickerLoading;
}
class DriveImportError extends Error{constructor(message:string,readonly authExpired=false){super(message);}}
function driveHttpError(status:number,stage:string){
 if(status===401)return new DriveImportError("Google Drive authorization expired. Reconnect and select the file again.",true);
 if(status===403)return new DriveImportError("Google Drive denied "+stage+". Check that the selected file permits downloads and your account has access (HTTP 403).");
 if(status===404)return new DriveImportError("Google Drive could not find or authorize the selected file (HTTP 404). Select it again or try a file you own.");
 if(status===429)return new DriveImportError("Google Drive is temporarily rate limited. Try again later (HTTP 429).");
 return new DriveImportError("Google Drive "+stage+" failed (HTTP "+status+").");
}
async function selectedFile(doc:PickerDoc,token:string,types:readonly string[],maxBytes:number,signal:AbortSignal){
 if(!doc.id||!/^[A-Za-z0-9_-]{1,256}$/.test(doc.id))throw new DriveImportError("Select a valid file.");
 const url="https://www.googleapis.com/drive/v3/files/"+encodeURIComponent(doc.id);
 const headers:Record<string,string>={Authorization:"Bearer "+token};
 if(doc.resourceKey&&/^[A-Za-z0-9_-]{1,256}$/.test(doc.resourceKey))headers["X-Goog-Drive-Resource-Keys"]=doc.id+"/"+doc.resourceKey;
 const options={headers,signal,cache:"no-store" as const,redirect:"error" as const};
 const meta=await fetch(url+"?fields=id,name,mimeType,size,capabilities(canDownload)&supportsAllDrives=true",options);
 if(!meta.ok)throw driveHttpError(meta.status,"metadata access");
 const data=await meta.json() as {name?:string;mimeType?:string;size?:string;capabilities?:{canDownload?:boolean}};
 const size=Number(data.size);
 if(!data.mimeType||!types.includes(data.mimeType))throw new DriveImportError("This editor does not support the selected file type. Choose a supported image or video.");
 if(data.capabilities?.canDownload===false)throw new DriveImportError("The file owner has disabled downloads. Choose another file.");
 if(!Number.isSafeInteger(size)||size<=0)throw new DriveImportError("Google Drive did not report a valid downloadable file size.");
 if(size>maxBytes)throw new DriveImportError("Selected file is "+(size/1000000).toFixed(2)+" MB. This editor allows up to "+(maxBytes/1000000).toFixed(2)+" MB. Choose a smaller file.");
 const result=await fetch(url+"?alt=media&supportsAllDrives=true",options);
 if(!result.ok)throw driveHttpError(result.status,"download");
 if(!result.body)throw new DriveImportError("Google Drive returned an empty download. Select the file again.");
 const reader=result.body.getReader();const chunks:Uint8Array<ArrayBuffer>[]=[];let total=0;
 try{
  while(true){const {value,done}=await reader.read();if(done)break;total+=value.byteLength;if(total>maxBytes){await reader.cancel();throw new DriveImportError("Download exceeded the editor limit of "+(maxBytes/1000000).toFixed(2)+" MB.");}chunks.push(new Uint8Array(value));}
 }finally{reader.releaseLock();}
 if(total!==size)throw new DriveImportError("File size changed during import. Select the file again.");
 return new File(chunks,(data.name||"Drive file").replace(/[\\/\u0000-\u001f]/g,"_").slice(0,180),{type:data.mimeType});
}
export default function DriveFilePicker({config,brandId,types,maxBytes,onFile,disabled=false,className,autoOpen=false}:{config:DrivePickerConfig;brandId:string;autoOpen?:boolean;types:readonly string[];maxBytes:number;onFile:(file:File)=>void|Promise<void>;disabled?:boolean;className?:string}){
 const [connected,setConnected]=useState<boolean|null>(null);
 const [ready,setReady]=useState(false);const [busy,setBusy]=useState(false);const [status,setStatus]=useState("");
 const latestFileHandler=useRef(onFile);const latestDisabled=useRef(disabled);
 useEffect(()=>{latestFileHandler.current=onFile;latestDisabled.current=disabled;},[onFile,disabled]);
 const mounted=useRef(false);const active=useRef(false);const controller=useRef<AbortController|null>(null);const pickerRef=useRef<PickerInstance|null>(null);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;active.current=false;controller.current?.abort();pickerRef.current?.setVisible(false);};},[]);
 async function driveRequest(action:string){const response=await fetch("/api/integrations/drive",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action,brandId}),cache:"no-store"});const result=await response.json();if(!response.ok)throw Error(result.error||"Drive connection unavailable.");return result;}
 useEffect(()=>{if(!config.persistent)return;let current=true;const check=()=>{void fetch("/api/integrations/drive",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"status",brandId}),cache:"no-store"}).then(async response=>{if(!response.ok)throw Error("Status unavailable");const data=await response.json();if(current)setConnected(data.connected===true);}).catch(()=>{if(current)setConnected(null);});};check();window.addEventListener("focus",check);void loadPicker().then(()=>{if(current)setReady(true);}).catch(()=>{});return()=>{current=false;window.removeEventListener("focus",check);};},[brandId,config.persistent]);
 async function prepare(){setBusy(true);setStatus("Loading Google Drive…");try{await loadPicker();if(mounted.current){setReady(true);setStatus("Ready. Select a file.");}}catch{if(mounted.current)setStatus("Google Drive is unavailable. Upload a file manually.");}finally{if(mounted.current)setBusy(false);}}
 function finish(message:string){active.current=false;controller.current=null;pickerRef.current=null;if(mounted.current){setStatus(message);setBusy(false);}}
 const session=useRef<{token:string;expiresAt:number}|null>(null);
 const [expiresAt,setExpiresAt]=useState(0);
 useEffect(()=>{if(!expiresAt)return;const timer=window.setTimeout(()=>{session.current=null;setExpiresAt(0);},Math.max(0,expiresAt-Date.now()));return()=>clearTimeout(timer);},[expiresAt]);
 function clearSession(){session.current=null;setExpiresAt(0);}
 function pick(){
  if(!ready||disabled||busy||active.current)return;
  const w=window as PickerWindow;const oauth=w.google?.accounts?.oauth2;const api=w.google?.picker;if(!oauth||!api){setStatus("Google Drive is unavailable.");return;}
  active.current=true;setBusy(true);
  const pickerApi=api;
  function openPicker(token:string){
   if(!mounted.current||!active.current)return;
   try{
    const view=new pickerApi.DocsView();view.setMimeTypes(types.join(","));if(pickerApi.DocsViewMode?.LIST&&view.setMode)view.setMode(pickerApi.DocsViewMode.LIST);
    pickerRef.current=new pickerApi.PickerBuilder().addView(view).setOAuthToken(token).setDeveloperKey(config.apiKey).setAppId(config.appId).setOrigin(window.location.origin).setCallback(async data=>{
     if(!mounted.current||!active.current)return;
     if(data.action===pickerApi.Action.CANCEL){finish("No file selected.");return;}
     if(data.action!==pickerApi.Action.PICKED||controller.current)return;
     const doc=data.docs?.[0];if(!doc){finish("No file selected.");return;}
     const abort=new AbortController();controller.current=abort;const timeout=window.setTimeout(()=>abort.abort(),60000);
     setStatus("Importing selected file…");
     try{
      const file=await selectedFile(doc,token,types,maxBytes,abort.signal);
      if(!mounted.current)return;
      if(abort.signal.aborted){finish("Google Drive download timed out. Try a smaller file.");return;}
      if(latestDisabled.current){finish("Editor is busy. Select the file again when ready.");return;}
      await latestFileHandler.current(file);finish("File handed to the editor. Check the editor upload status.");
     }catch(error){
      if(error instanceof DriveImportError&&error.authExpired){clearSession();if(config.persistent)setStatus("Drive token expired. Open Drive again to renew.");}
      finish(error instanceof DriveImportError?error.message:abort.signal.aborted?"Google Drive download timed out. Try a smaller file.":"Google Drive transfer could not complete. Check your internet connection and try again.");
     }finally{clearTimeout(timeout);}
    }).build();pickerRef.current.setVisible(true);setStatus("Select one file from Drive.");
   }catch{finish("Google Picker could not open.");}
  }
  if(config.persistent){
   setStatus("Opening connected Google Drive…");
   void driveRequest("token").then(result=>{if(!mounted.current||!active.current)return;if(!result.connected||typeof result.accessToken!=="string"){setConnected(false);finish(result.expired?"Google authorization expired. Reconnect Drive.":"Connect Google Drive once before selecting files.");return;}setConnected(true);openPicker(result.accessToken);}).catch(error=>finish(error instanceof Error?error.message:"Could not renew Drive."));
   return;
  }
  if(session.current&&session.current.expiresAt>Date.now()+15000){openPicker(session.current.token);return;}
  clearSession();setStatus("Choose your Google account.");
  try{
   const client=oauth.initTokenClient({client_id:config.clientId,scope:SCOPE,include_granted_scopes:false,error_callback:()=>finish("Google authorization was cancelled or unavailable."),callback:response=>{
    if(!mounted.current||!active.current)return;
    if(response.error||!response.access_token){finish("Drive permission was not granted.");return;}
    if(response.scope&&!response.scope.split(/\s+/).includes(SCOPE)){finish("Selected-file Drive permission was not granted.");return;}
    const seconds=Number(response.expires_in);
    if(Number.isFinite(seconds)&&seconds>30){const expiration=Date.now()+Math.min(seconds,3600)*1000-15000;session.current={token:response.access_token,expiresAt:expiration};setExpiresAt(expiration);}
    openPicker(response.access_token);
   }});client.requestAccessToken({prompt:""});
  }catch{finish("Google authorization could not start.");}
 }
 const openedAutomatically=useRef(false);
 useEffect(()=>{if(autoOpen&&config.persistent&&connected===true&&ready&&!disabled&&!busy&&!openedAutomatically.current){openedAutomatically.current=true;pick();}},[autoOpen,config.persistent,connected,ready,disabled,busy]);
 const connectHref="/api/integrations/drive?action=connect&brandId="+encodeURIComponent(brandId);
 return <div className="min-w-0">
 {config.persistent&&connected===false&&!disabled&&!busy?<a className="ar-media-provider-button" href={connectHref} target="_blank" rel="noopener noreferrer"><MediaSourceIcon name="drive" size={22}/><span>Connect Drive</span></a>:<button type="button" className={"ar-media-provider-button "+(className??"rounded-md border border-[#0F52BA] px-3 py-2 text-sm font-semibold text-[#0F52BA]")} disabled={disabled||busy||(Boolean(config.persistent)&&connected===null)} onClick={()=>ready?pick():void prepare()} title="Select file from Google Drive" aria-label="Select file from Google Drive"><MediaSourceIcon name="drive" size={22}/><span>{busy?"…":config.persistent&&connected?"Choose files":expiresAt?"Drive · session ready":"Drive"}</span></button>}
 {config.persistent&&connected===true&&<button type="button" disabled={busy} className="mt-1 text-xs underline" onClick={()=>{setBusy(true);void driveRequest("disconnect").then(()=>{clearSession();setConnected(false);setStatus("Drive disconnected from ARSTARCOM.");}).catch(error=>setStatus(error instanceof Error?error.message:"Could not disconnect.")).finally(()=>setBusy(false));}}>Disconnect Drive</button>}
 {!config.persistent&&expiresAt>0&&<button type="button" disabled={busy} className="mt-1 text-xs underline" onClick={()=>{clearSession();setStatus("Drive session cleared.");}}>Clear Drive session</button>}
 <p className="mt-1 text-xs">Max {(maxBytes/1000000).toFixed(2)} MB · {config.persistent?(connected?"Connected":connected===null?"Checking connection…":"Not connected"):"Session only"}</p>{status&&<p role="status" className="mt-1 text-xs">{status}</p>}</div>;
}
