"use client";
import {useState} from "react";
export default function WebsiteKeyControls({brandId,initialActive}:{brandId:string;initialActive:boolean}){
 const [active,setActive]=useState(initialActive),[key,setKey]=useState(""),[busy,setBusy]=useState(false),[status,setStatus]=useState("");
 async function change(action:"rotate"|"revoke"){
 if(active&&!window.confirm(action==="rotate"?"Replace the existing website key?":"Revoke website access?"))return;
 setBusy(true);setStatus("");setKey("");
 try{const r=await fetch("/api/crm/website/keys",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({brandId,action}),cache:"no-store"});const p=await r.json();if(!r.ok){setStatus(p.error||"Unable to update.");return}setActive(p.active===true);setKey(typeof p.key==="string"?p.key:"");setStatus(action==="rotate"?"Key created.":"Access revoked.")}catch{setStatus("Unable to update.")}finally{setBusy(false)}
 }
 return <div className="ar-website-key"><div className="ar-header-actions"><button disabled={busy} onClick={()=>change("rotate")}>{active?"Replace key":"Create key"}</button>{active&&<button disabled={busy} onClick={()=>change("revoke")}>Revoke</button>}</div>{status&&<small role="status">{status}</small>}{key&&<div><label>Server key (shown once)<input readOnly value={key} onFocus={e=>e.currentTarget.select()}/></label><button onClick={async()=>{try{await navigator.clipboard.writeText(key);setStatus("Copied.")}catch{setStatus("Select and copy the key.")}}}>Copy key</button><p>Keep it in your website server environment, never in browser code.</p></div>}</div>
}
