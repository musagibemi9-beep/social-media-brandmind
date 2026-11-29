"use client";
import Link from "next/link";
import {useEffect,useState} from "react";
type State="checking"|"connected"|"disconnected"|"unavailable";
export default function DriveConnection({brandId,provider="drive"}:{brandId:string;provider?:"drive"|"onedrive"|"canva"}){
 const [state,setState]=useState<State>("checking");
 const [message,setMessage]=useState("");
 const [busy,setBusy]=useState(false);
 const [refresh,setRefresh]=useState(0);
 async function request(action:string){
  const response=await fetch(("/api/integrations/"+provider),{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action,brandId}),cache:"no-store"});
  const result=await response.json();
  if(!response.ok)throw Error(result.error||"Connection unavailable.");
  return result;
 }
 useEffect(()=>{
  let active=true;
  const check=()=>{void fetch(("/api/integrations/"+provider),{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"status",brandId}),cache:"no-store"}).then(async res=>{if(!res.ok)throw Error("Could not check Drive connection.");return res.json();}).then(data=>{if(active)setState(data.configured===false?"unavailable":data.connected===true?"connected":"disconnected");}).catch(()=>{if(active)setState("unavailable");});};
  check();window.addEventListener("focus",check);
  return()=>{active=false;window.removeEventListener("focus",check);};
 },[brandId,refresh,provider]);
 const href="/api/integrations/"+provider+"?action=connect&brandId="+encodeURIComponent(brandId);
 const button="inline-flex min-h-9 items-center rounded-md px-3 py-2 text-xs font-semibold";
 return <div className="space-y-2">
 <p role="status" className={"text-xs font-medium "+(state==="connected"?"text-green-600":"")}>{state==="connected"?"Connected":state==="disconnected"?"Not connected":state==="checking"?"Checking connection…":"Connection unavailable"}</p>
 {state==="connected"?<div className="flex flex-wrap items-center gap-2"><Link className={button+" bg-[#0F52BA] text-white"} href={"/dashboard/content-studio?"+new URLSearchParams({brandId,importProvider:provider,openPicker:"1"}).toString()}>{provider==="canva"?"Browse designs":"Choose files"}</Link><button type="button" disabled={busy} className={button+" border"} onClick={()=>{setBusy(true);setMessage("");void request("disconnect").then(()=>{setState("disconnected");setMessage("Account disconnected.");}).catch(e=>setMessage(e instanceof Error?e.message:"Could not disconnect.")).finally(()=>setBusy(false));}}>Disconnect</button></div>:state==="disconnected"?<a className={button+" bg-[#0F52BA] text-white"} href={href}>Connect</a>:state==="unavailable"?<button type="button" className={button+" border"} onClick={()=>{setState("checking");setRefresh(n=>n+1);}}>Retry</button>:null}
 {message&&<p role="status" className="text-xs">{message}</p>}
 </div>;
}
