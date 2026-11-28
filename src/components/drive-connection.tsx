"use client";
import {useEffect,useState} from "react";
export default function DriveConnection({brandId}:{brandId:string}){
 const [connected,setConnected]=useState<boolean|null>(null);
 const [message,setMessage]=useState("");
 const [busy,setBusy]=useState(false);
 async function request(action:string){
  const response=await fetch("/api/integrations/drive",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action,brandId}),cache:"no-store"});
  const result=await response.json();
  if(!response.ok)throw Error(result.error||"Connection unavailable.");
  return result;
 }
 useEffect(()=>{
  let active=true;
  const check=()=>{void fetch("/api/integrations/drive",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"status",brandId}),cache:"no-store"}).then(async res=>{if(!res.ok)throw Error("Could not check Drive connection.");return res.json();}).then(data=>{if(active)setConnected(data.connected===true);}).catch(()=>{if(active)setConnected(null);});};
  check();window.addEventListener("focus",check);
  return()=>{active=false;window.removeEventListener("focus",check);};
 },[brandId]);
 const href="/api/integrations/drive?action=connect&brandId="+encodeURIComponent(brandId);
 return <div className="space-y-2">
 <p className="text-xs" role="status">{connected===true?"Saved connection · access renews when needed":connected===false?"Not connected":"Checking connection status…"}</p>
 {connected===true?<button type="button" disabled={busy} className="rounded-md border px-3 py-2 text-xs font-semibold" onClick={()=>{setBusy(true);void request("disconnect").then(()=>{setConnected(false);setMessage("Disconnected from ARSTARCOM.");}).catch(e=>setMessage(e instanceof Error?e.message:"Could not disconnect.")).finally(()=>setBusy(false));}}>Disconnect</button>:<a className="inline-flex rounded-md border px-3 py-2 text-xs font-semibold" href={href}>Connect Google Drive</a>}
 {message&&<p role="status" className="text-xs">{message}</p>}
 <p className="text-xs">Disconnect removes the saved connection here. Review Google Account permissions separately if you want to revoke access at Google.</p>
 </div>;
}
