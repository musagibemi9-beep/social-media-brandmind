"use client";

import {useState} from "react";
type Result={
  verified:boolean;
  providerId:string|null;
  name:string|null;
  username:string|null;
  message:string;
  brandName:string;
  platform:string;
  storedName:string;
};
export default function ProviderIdentityCheck({accountId}: {accountId:string}){
  const [result,setResult]=useState<Result|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  async function check(){
    if(busy)return;
    setBusy(true);setError("");
    try{
      const response=await fetch("/api/social/accounts/inspect-identity",{
        method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({accountId}),
      });
      const data=await response.json().catch(()=>({}));
      if(!response.ok)throw new Error(data.error??"Identity verification failed.");
      setResult(data as Result);
    }catch(e){setError(e instanceof Error?e.message:"Unable to inspect the provider.");}
    finally{setBusy(false);}
  }
  const actual=result?.name||result?.username||"Identity unavailable";
  const mismatch=result?.verified && result.storedName.trim().toLowerCase()!==actual.trim().toLowerCase();
  return <div className="mt-3 rounded-xl border border-white/10 bg-black/20 p-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="text-[11px] font-semibold text-white/65">Actual provider identity</p>
      <button type="button" onClick={check} disabled={busy}
        className="rounded-lg border border-white/15 bg-white/[.08] px-2.5 py-1.5 text-[11px] font-semibold text-white/80 disabled:opacity-40">
        {busy?"Checking…":"Check actual profile"}
      </button>
    </div>
    {result&&<div role="status" className="mt-2 space-y-1 text-[11px] leading-4 text-white/65">
      {result.verified ? <>
        <p><span className="text-white/40">Provider account:</span> <strong className="text-white">{actual}</strong></p>
        {result.username&&<p><span className="text-white/40">Username:</span> @{result.username.replace(/^@/,"")}</p>}
        <p><span className="text-white/40">Account ID:</span> {result.providerId}</p>
        {mismatch&&<p className="rounded-lg border border-amber-200/20 bg-amber-200/[.06] p-2 text-amber-100">
          Saved label: “{result.storedName}”. Provider returned “{actual}”. Confirm this is the destination you intended before publishing.
        </p>}
        <p>BrandMind brand: {result.brandName}</p>
      </> : <p className="text-amber-100">{result.message}</p>}
    </div>}
    {error&&<p role="alert" className="mt-2 text-[11px] text-red-200">{error}</p>}
  </div>;
}
