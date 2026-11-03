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
      setMessage("Verification recorded. The publishing summary has been updated.");
      router.refresh();
    } catch(error) {
      setMessage(error instanceof Error?error.message:"Could not resolve the post.");
    } finally {setBusy(false);}
  }

  return (
    <form onSubmit={submit} className="mt-4 space-y-3 rounded-2xl border border-amber-300/20 bg-amber-300/[0.04] p-4">
      <p className="text-xs font-semibold text-amber-100">Resolve only after checking {platform} directly</p>
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="flex cursor-pointer gap-2 rounded-xl border border-white/10 p-3 text-xs text-white/80">
          <input type="radio" name={targetId+"-decision"} checked={decision==="published"}
            onChange={()=>setDecision("published")} disabled={busy||done}/>
          <span><strong className="block">I found the post</strong>Record its public link</span>
        </label>
        <label className="flex cursor-pointer gap-2 rounded-xl border border-white/10 p-3 text-xs text-white/80">
          <input type="radio" name={targetId+"-decision"} checked={decision==="failed"}
            onChange={()=>setDecision("failed")} disabled={busy||done}/>
          <span><strong className="block">I verified it was not published</strong>Mark as failed; do not repost</span>
        </label>
      </div>
      {decision==="published" && (
        <label className="block text-xs text-white/75">
          Direct link to the published {platform} post
          <input type="url" required value={evidenceUrl} disabled={busy||done}
            onChange={e=>setEvidenceUrl(e.target.value)}
            placeholder="https://..." className="mt-1 w-full rounded-xl border border-white/15 bg-black/20 px-3 py-2 text-sm text-white outline-none"/>
        </label>
      )}
      <label className="block text-xs text-white/75">
        Explain what you verified (16+ characters)
        <textarea required minLength={16} maxLength={1500} rows={2} value={explanation}
          onChange={e=>setExplanation(e.target.value)} disabled={busy||done}
          placeholder="Checked the native account feed and confirmed the exact content and date…"
          className="mt-1 w-full resize-y rounded-xl border border-white/15 bg-black/20 px-3 py-2 text-sm text-white outline-none"/>
      </label>
      <label className="flex items-start gap-2 text-xs text-white/70">
        <input type="checkbox" required checked={acknowledged} onChange={e=>setAcknowledged(e.target.checked)}
          disabled={busy||done}/>
        <span>I inspected the real provider and understand this records a <strong>manual attestation</strong>, not an API-verified receipt. BrandMind will not automatically repost this destination.</span>
      </label>
      <button type="submit" disabled={busy||done||!acknowledged}
        className="rounded-xl bg-white px-4 py-2 text-xs font-bold text-zinc-950 disabled:opacity-40">
        {busy?"Recording…":done?"Recorded":"Record verified outcome"}
      </button>
      {message&&<p role="status" className="text-xs text-white/75">{message}</p>}
    </form>
  );
}
