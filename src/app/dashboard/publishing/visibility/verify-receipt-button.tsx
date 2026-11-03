"use client";

import {useState} from "react";
import {useRouter} from "next/navigation";

type Check = {
  state:"public_visible"|"provider_found"|"not_found"|"unverified";
  providerPermalink:string|null;
  providerIdentity:string|null;
  message:string;
  checkedAt:string;
};
type Props = {targetId:string; initial:Check|null; savedAccountName:string|null};

function label(state:Check["state"]):string{
  if(state==="public_visible")return "Verified publicly visible";
  if(state==="provider_found")return "Retrievable through provider API";
  if(state==="not_found")return "Provider reports not found";
  return "Unable to verify";
}
function tone(state:Check["state"]):string{
  if(state==="public_visible")return "text-emerald-200 border-emerald-300/20 bg-emerald-300/[.06]";
  if(state==="provider_found")return "text-cyan-200 border-cyan-300/20 bg-cyan-300/[.06]";
  if(state==="not_found")return "text-rose-200 border-rose-300/25 bg-rose-300/[.08]";
  return "text-amber-100 border-amber-200/20 bg-amber-200/[.06]";
}
function safeUrl(raw:string|null):string|null{
  if(!raw)return null;
  try{
    const parsed=new URL(raw);
    if(parsed.protocol!=="https:"||parsed.username||parsed.password)return null;
    if(!["bsky.app","www.facebook.com","facebook.com","www.instagram.com","instagram.com",
      "www.linkedin.com","linkedin.com","x.com","www.x.com"].includes(parsed.hostname.toLowerCase()))return null;
    return parsed.toString();
  }catch{return null;}
}
export default function VerifyReceiptButton({targetId,initial,savedAccountName}:Props){
  const router=useRouter();
  const [result,setResult]=useState<Check|null>(initial);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  async function inspect(){
    if(busy)return;
    setBusy(true);setError("");
    try{
      const response=await fetch("/api/publishing/verify-visibility",{
        method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({targetId}),
      });
      const body=await response.json().catch(()=>({}));
      if(!response.ok)throw new Error(body.error??"Unable to verify provider receipt.");
      setResult(body as Check);router.refresh();
    }catch(e){setError(e instanceof Error?e.message:"Unable to verify provider receipt.");}
    finally{setBusy(false);}
  }
  const href=result?safeUrl(result.providerPermalink):null;
  return <div className="mt-3 border-t border-white/10 pt-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <span className={"rounded-lg border px-2.5 py-1 text-[11px] font-semibold "+
        (result?tone(result.state):"border-white/10 bg-white/5 text-white/55")}>
        {result?label(result.state):"Not independently checked"}
      </span>
      <button type="button" disabled={busy} onClick={inspect}
        className="rounded-xl border border-white/15 bg-white/10 px-3 py-2 text-xs font-semibold text-white/85 hover:bg-white/15 disabled:opacity-40">
        {busy?"Checking…":"Verify with provider"}
      </button>
    </div>
    {result&&<div role="status" className="mt-2 text-xs leading-5 text-white/65">
      <p>{result.message}</p>
      {result.providerIdentity&&<p className="mt-1 text-amber-100">
        Provider-reported identity: <strong>@{result.providerIdentity.replace(/^@/,"")}</strong>
        {savedAccountName&&!savedAccountName.toLowerCase().includes(result.providerIdentity.toLowerCase())
          ?" — compare this with the saved destination label above.":""}
      </p>}
      <p className="mt-1 text-[11px] text-white/35">Last checked {new Date(result.checkedAt).toLocaleString("en-UG")}</p>
      {href&&<a href={href} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block text-cyan-200 underline underline-offset-2">Open provider post</a>}
    </div>}
    {error&&<p role="alert" className="mt-2 text-xs text-rose-200">{error}</p>}
  </div>;
}
