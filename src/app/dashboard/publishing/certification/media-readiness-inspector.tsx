"use client";

import { useState } from "react";

type Status = "ready" | "blocked" | "unverified";
type Item = {index:number;status:Status;code:string;message:string;kind:string|null;byteLength:number|null};
type Report = {
  contentId:string;
  checkedAt:string;
  mediaCount:number;
  platforms:{platform:string;status:Status;ready:number;blocked:number;unverified:number;items:Item[]}[];
};

export default function MediaReadinessInspector({contentId,title,brandName,mediaCount}:{
  contentId:string;title:string;brandName:string;mediaCount:number;
}) {
  const [busy,setBusy]=useState(false);
  const [report,setReport]=useState<Report|null>(null);
  const [error,setError]=useState("");
  async function inspect() {
    if(busy)return;
    setBusy(true);setReport(null);setError("");
    try {
      const response=await fetch("/api/publishing/media-readiness",{
        method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({contentId}),
      });
      const data=await response.json().catch(()=>({}));
      if(!response.ok) throw new Error(data.error??"Unable to inspect stored media.");
      setReport(data as Report);
    }catch(e){setError(e instanceof Error?e.message:"Unable to inspect media.");}
    finally{setBusy(false);}
  }
  return <article className="rounded-2xl border border-white/10 bg-white/[0.035] p-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0">
        <p className="text-[10px] font-semibold uppercase tracking-widest text-violet-200/65">{brandName}</p>
        <h3 className="mt-1 truncate text-sm font-semibold text-white/90">{title}</h3>
        <p className="mt-1 text-xs text-white/45">{mediaCount} media file{mediaCount!==1?"s":""} · Read-only inspection</p>
      </div>
      <button type="button" onClick={inspect} disabled={busy}
        className="rounded-xl border border-white/15 bg-white/10 px-3 py-2 text-xs font-semibold text-white hover:bg-white/15 disabled:opacity-40">
        {busy?"Inspecting…":"Check media"}
      </button>
    </div>
    {error&&<p role="alert" className="mt-3 text-xs text-red-200">{error}</p>}
    {report&&<div role="status" className="mt-3 space-y-2">
      {report.platforms.length===0?
        <p className="text-xs text-amber-200">No connected destination exists for this brand. Connect a provider to check platform-specific readiness.</p>:
        report.platforms.map(p=><div key={p.platform} className="rounded-xl border border-white/10 bg-black/20 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <strong className="text-xs capitalize">{p.platform}</strong>
            <span className={"text-[11px] font-semibold "+
              (p.status==="ready"?"text-emerald-300":p.status==="blocked"?"text-rose-300":"text-amber-200")}>
              {p.status==="ready"?"Stored media ready":p.status==="blocked"?"Media blocked":"Not fully verified"}
            </span>
          </div>
          <p className="mt-1 text-[11px] text-white/55">{p.ready} ready · {p.blocked} blocked · {p.unverified} unverified</p>
          {p.items.filter(item=>item.status!=="ready").map(item=>
            <p key={item.index} className="mt-2 text-xs leading-5 text-amber-100/80">
              File {item.index+1}: {item.message}
            </p>)}
        </div>)}
      <p className="text-[10px] text-white/35">
        Verified file bytes, not account permissions or actual provider publication.
      </p>
    </div>}
  </article>;
}
