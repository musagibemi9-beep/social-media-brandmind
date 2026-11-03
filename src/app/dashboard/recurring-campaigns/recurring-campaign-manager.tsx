"use client";
import {useCallback,useEffect,useState} from "react";
import Link from "next/link";

type Occurrence={id:string;local_date:string;scheduled_at:string;status:string;
  recurring_prepared_drafts:{content_id:string}|{content_id:string}[]|null};
type Campaign={id:string;name:string;status:"active"|"paused"|"canceled";
  start_date:string;end_date:string;local_time:string;time_zone:string;
  template_caption:string;recurring_draft_occurrences:Occurrence[]};

export default function RecurringCampaignManager(){
  const [campaigns,setCampaigns]=useState<Campaign[]>([]);
  const [busy,setBusy]=useState("");
  const [preparing,setPreparing]=useState("");
  const [error,setError]=useState("");
  const [loading,setLoading]=useState(true);
  const load=useCallback(async()=>{
    setLoading(true);
    try{
      const response=await fetch("/api/recurring-campaigns",{cache:"no-store"});
      const data=await response.json().catch(()=>({}));
      if(!response.ok)throw new Error(data.error??"Unable to read campaigns.");
      setCampaigns(Array.isArray(data.campaigns)?data.campaigns:[]);
      setError("");
    }catch(e){setError(e instanceof Error?e.message:"Unable to read campaigns.");}
    finally{setLoading(false);}
  },[]);
  useEffect(()=>{void load();},[load]);
  async function change(id:string,status:"active"|"paused"|"canceled"){
    if(busy)return;
    if(status==="canceled"&&!window.confirm("Cancel this recurring draft campaign? It cannot be reactivated. Existing content in your library is unaffected."))return;
    setBusy(id);setError("");
    try{
      const response=await fetch("/api/recurring-campaigns",{
        method:"PATCH",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({id,status}),
      });
      const result=await response.json().catch(()=>({}));
      if(!response.ok)throw new Error(result.error??"Unable to change status.");
      setCampaigns(current=>current.map(c=>c.id===id?{...c,status}:c));
    }catch(e){setError(e instanceof Error?e.message:"Unable to change status.");}
    finally{setBusy("");}
  }
  async function prepare(occurrenceId:string){
    if(preparing)return;
    setPreparing(occurrenceId);setError("");
    try{
      const response=await fetch("/api/recurring-campaigns/prepare",{
        method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({occurrenceId}),
      });
      const result=await response.json().catch(()=>({}));
      if(!response.ok)throw new Error(result.error??"Draft preparation failed.");
      await load();
    }catch(e){setError(e instanceof Error?e.message:"Draft preparation failed.");}
    finally{setPreparing("");}
  }
  return <section className="mt-6">
    {error&&<p role="alert" className="mb-4 rounded-xl border border-rose-300/20 bg-rose-300/[.05] p-3 text-sm text-rose-100">{error}</p>}
    {loading?<p className="text-sm text-white/50">Loading saved campaign drafts…</p>:
    !campaigns.length?<div className="rounded-2xl border border-dashed border-white/15 p-8 text-sm text-white/55">
      No recurring drafts saved yet. Open Calendar and select Plan recurring dates to create one.
    </div>:
    <div className="grid gap-4 md:grid-cols-2">
      {campaigns.map(c=><article key={c.id} className="rounded-2xl border border-white/10 bg-white/[.035] p-5">
        <div className="flex items-start justify-between gap-3">
          <h2 className="text-base font-semibold">{c.name}</h2>
          <span className="rounded-lg border border-white/10 bg-white/[.06] px-2.5 py-1 text-xs capitalize text-white/70">{c.status}</span>
        </div>
        <p className="mt-2 text-xs text-white/45">{c.start_date} – {c.end_date} · {c.local_time} ({c.time_zone})</p>
        {c.template_caption&&<p className="mt-3 line-clamp-3 text-sm leading-6 text-white/60">{c.template_caption}</p>}
        <p className="mt-3 text-xs text-white/55">{c.recurring_draft_occurrences?.length??0} draft dates saved · 0 posts auto-published</p>
        <div className="mt-4 flex flex-wrap gap-2">
          {c.status==="paused"&&<button type="button" disabled={busy===c.id}
            onClick={()=>void change(c.id,"active")}
            className="rounded-lg border border-cyan-300/30 px-3 py-2 text-xs font-semibold text-cyan-100 disabled:opacity-40">Resume draft plan</button>}
          {c.status==="active"&&<button type="button" disabled={busy===c.id}
            onClick={()=>void change(c.id,"paused")}
            className="rounded-lg border border-white/15 px-3 py-2 text-xs font-semibold text-white/80 disabled:opacity-40">Pause plan</button>}
          {c.status!=="canceled"&&<button type="button" disabled={busy===c.id}
            onClick={()=>void change(c.id,"canceled")}
            className="rounded-lg border border-rose-300/25 px-3 py-2 text-xs font-semibold text-rose-200 disabled:opacity-40">Cancel</button>}
        </div>
        <details className="mt-4 border-t border-white/10 pt-3">
          <summary className="cursor-pointer text-xs font-semibold text-white/65">Preview saved dates</summary>
          <div className="mt-3 max-h-48 space-y-1 overflow-y-auto">
            {(c.recurring_draft_occurrences??[]).slice().sort((a,b)=>a.scheduled_at.localeCompare(b.scheduled_at))
              .map(o=>{
                const prepared=Array.isArray(o.recurring_prepared_drafts)?
                  o.recurring_prepared_drafts[0]:o.recurring_prepared_drafts;
                return <div key={o.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[.05] py-2">
                  <span className="text-xs text-white/55">{o.local_date} · {o.status}</span>
                  {prepared?.content_id?
                    <Link className="text-xs font-semibold text-cyan-200 underline" href={"/dashboard/content-studio?contentId="+encodeURIComponent(prepared.content_id)}>
                      Edit draft
                    </Link>:
                    c.status==="active" && o.status==="draft" && new Date(o.scheduled_at).getTime()>Date.now()?
                    <button type="button" disabled={!!preparing} onClick={()=>void prepare(o.id)}
                      className="rounded-lg border border-violet-300/30 px-2 py-1 text-xs font-semibold text-violet-200 disabled:opacity-40">
                      {preparing===o.id?"Preparing…":"Prepare draft"}
                    </button>:
                    <span className="text-[11px] text-white/35">Not available</span>}
                </div>;
              })}
          </div>
        </details>
      </article>)}
    </div>}
    <p className="mt-5 text-xs leading-5 text-amber-100/65">
      Prepare draft creates exactly one editable content item for the selected date. It does not queue, schedule or publish. Review the prepared content in the composer and explicitly choose destinations and a time when ready.
    </p>
  </section>;
}
