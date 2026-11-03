"use client";

import {useState} from "react";
import {useRouter} from "next/navigation";

type Props = {targetIds:string[]; outstanding:number};
type Progress = {done:number; total:number; failed:number; outcomes:Record<string,number>};

export default function VerifyOutstandingButton({targetIds,outstanding}:Props){
  const router=useRouter();
  const [running,setRunning]=useState(false);
  const [progress,setProgress]=useState<Progress|null>(null);
  const [error,setError]=useState("");
  async function verify(){
    if(running||!targetIds.length)return;
    setRunning(true);
    setError("");
    const outcomes:Record<string,number>={};
    let failed=0;
    setProgress({done:0,total:targetIds.length,failed:0,outcomes:{}});
    try{
      // Single-flight, user-initiated, read-only checks. Each API call enforces
      // workspace access and a 60-second receipt cache on the server.
      for(let i=0;i<targetIds.length;i++){
        try{
          const response=await fetch("/api/publishing/verify-visibility",{
            method:"POST",headers:{"Content-Type":"application/json"},
            body:JSON.stringify({targetId:targetIds[i]}),
          });
          const result=await response.json().catch(()=>({}));
          if(!response.ok){
            if(response.status===401||response.status===403){
              setError("Your session or workspace permissions changed. Sign in again before continuing.");
              failed++;
              setProgress({done:i+1,total:targetIds.length,failed,outcomes:{...outcomes}});
              break;
            }
            failed++;
          }else{
            const state=typeof result.state==="string"?result.state:"unverified";
            outcomes[state]=(outcomes[state]??0)+1;
          }
        }catch{failed++;}
        setProgress({done:i+1,total:targetIds.length,failed,outcomes:{...outcomes}});
      }
    }finally{
      setRunning(false);
      router.refresh();
    }
  }
  return <div className="flex flex-col items-start gap-2">
    <button type="button" onClick={verify} disabled={running||!targetIds.length}
      className="rounded-xl border border-cyan-300/30 bg-cyan-300/10 px-3 py-2 text-xs font-semibold text-cyan-100 hover:bg-cyan-300/15 disabled:cursor-not-allowed disabled:opacity-40">
      {running?"Verifying destinations…":outstanding>0?"Verify outstanding ("+outstanding+")":"All displayed destinations checked"}
    </button>
    {progress&&<p role="status" aria-live="polite" className="text-xs text-white/60">
      Checked {progress.done}/{progress.total}
      {" · Public "+(progress.outcomes.public_visible??0)}
      {" · Provider found "+(progress.outcomes.provider_found??0)}
      {" · Unverified "+(progress.outcomes.unverified??0)}
      {" · Not found "+(progress.outcomes.not_found??0)}
      {" · Errors "+progress.failed}
    </p>}
    {error&&<p role="alert" className="text-xs text-rose-200">{error}</p>}
    <p className="max-w-md text-[11px] leading-5 text-white/45">
      Read-only provider checks, one at a time. This does not publish, retry, delete, reconnect, or certify a social account.
    </p>
  </div>;
}
