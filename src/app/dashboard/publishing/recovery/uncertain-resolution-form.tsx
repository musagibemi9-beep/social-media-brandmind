"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function UncertainPublishingResolutionForm({targetId,platform}:{
  targetId:string; platform:string;
}) {
  const router = useRouter();
  const [decision,setDecision] = useState<"published"|"failed">("published");
  const [evidenceUrl,setEvidenceUrl] = useState("");
  const [explanation,setExplanation] = useState("");
  const [acknowledged,setAcknowledged] = useState(false);
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState("");
  const [done,setDone] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if(busy || done) return;
    setBusy(true);setMessage("");
    try {
      const response=await fetch("/api/publishing/resolve-uncertain",{
        method:"POST",
        headers:{"Content-Type":"application/json"},
        body:JSON.stringify({targetId,resolution:decision,
          evidenceUrl:decision==="published"?evidenceUrl.trim():null,
          explanation,acknowledged,
        }),
      });
      const body=await response.json().catch(()=>({}));
      if(!response.ok) throw new Error(body.error??"Could not save the verified outcome.");
      setDone(true);
      setMessage("Status saved.");
      router.refresh();
    } catch(error) {
      setMessage(error instanceof Error?error.message:"Could not resolve the post.");
    } finally {setBusy(false);}
  }

  return (
    <form onSubmit={submit} className="ar-recovery-form mt-3 space-y-3">
      <p className="text-xs font-semibold text-slate-700">Check the post on {platform} first.</p>
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="flex cursor-pointer gap-2 rounded-xl border border-slate-200 p-3 text-xs text-slate-700">
          <input type="radio" name={targetId+"-decision"} checked={decision==="published"}
            onChange={()=>setDecision("published")} disabled={busy||done}/>
          <span><strong className="block">I found the post</strong></span>
        </label>
        <label className="flex cursor-pointer gap-2 rounded-xl border border-slate-200 p-3 text-xs text-slate-700">
          <input type="radio" name={targetId+"-decision"} checked={decision==="failed"}
            onChange={()=>setDecision("failed")} disabled={busy||done}/>
          <span><strong className="block">Post not found</strong></span>
        </label>
      </div>
      {decision==="published" && (
        <label className="block text-xs text-slate-700">
          Post link
          <input type="url" required value={evidenceUrl} disabled={busy||done}
            onChange={e=>setEvidenceUrl(e.target.value)}
            placeholder="https://..." className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none"/>
        </label>
      )}
      <label className="block text-xs text-slate-700">
        Verification note
        <textarea required minLength={16} maxLength={1500} rows={2} value={explanation}
          onChange={e=>setExplanation(e.target.value)} disabled={busy||done}
          placeholder="What did you find?"
          className="mt-1 w-full resize-y rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none"/>
      </label>
      <label className="flex items-start gap-2 text-xs text-slate-700">
        <input type="checkbox" required checked={acknowledged} onChange={e=>setAcknowledged(e.target.checked)}
          disabled={busy||done}/>
        <span>I checked the post on {platform}.</span>
      </label>
      <button type="submit" disabled={busy||done||!acknowledged}
        className="rounded-xl bg-[#0F52BA] px-4 py-2 text-xs font-bold text-white disabled:opacity-40">
        {busy?"Recording…":done?"Recorded":"Save status"}
      </button>
      {message&&<p role="status" className="text-xs text-slate-700">{message}</p>}
    </form>
  );
}
