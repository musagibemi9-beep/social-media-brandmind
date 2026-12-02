"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";

type Generated = { title: string; caption: string; hashtags: string[]; rationale: string };
type Draft = { id: string; title: string | null; caption: string; platform: string; topic: string; created_at: string };

const platforms = ["facebook", "instagram", "linkedin", "bluesky", "multi-platform"] as const;

export default function BrandContentStudioPage() {
  const params = useParams<{ brandId: string }>();
  const brandId = params.brandId;
  const [platform, setPlatform] = useState<(typeof platforms)[number]>("multi-platform");
  const [contentType, setContentType] = useState("social post");
  const [topic, setTopic] = useState("");
  const [sourceContent, setSourceContent] = useState("");
  const [generated, setGenerated] = useState<Generated | null>(null);
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [feedbackText, setFeedbackText] = useState("");
  const [feedbackSubmitting, setFeedbackSubmitting] = useState(false);
  const [feedbackMessage, setFeedbackMessage] = useState("");

  async function loadDrafts() {
    const response = await fetch(`/api/content-drafts?brandId=${encodeURIComponent(brandId)}`);
    const data = await response.json();
    if (response.ok) setDrafts(data.drafts ?? []);
  }

  useEffect(() => {
    let active = true;
    void fetch(`/api/content-drafts?brandId=${encodeURIComponent(brandId)}`)
      .then(async (response) => {
        const data = await response.json();
        if (active && response.ok) setDrafts(data.drafts ?? []);
      })
      .catch(() => {});
    return () => { active = false; };
  }, [brandId]);

  async function generate() {
    setLoading(true); setError(""); setMessage("");
    try {
      const response = await fetch("/api/ai/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ brandId, sourceTitle: topic || null, sourceContent, platform, objective: topic || "Create a useful social post", format: contentType }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Generation failed.");
      setGenerated(data.result);
    } catch (e) { setError(e instanceof Error ? e.message : "Generation failed."); }
    finally { setLoading(false); }
  }

  async function submitFeedback() {
    const trimmedFeedback = feedbackText.trim();
    if (!trimmedFeedback) return;
    setFeedbackSubmitting(true);
    setFeedbackMessage("");
    try {
      const response = await fetch("/api/ai/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          brandId,
          eventType: "feedback",
          feedbackText: trimmedFeedback,
          metadata: { platform, objective: topic || "unspecified", format: contentType },
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to save feedback.");
      setFeedbackText("");
      setFeedbackMessage("Feedback saved and will guide future generations for this brand.");
    } catch (e) {
      setFeedbackMessage(e instanceof Error ? e.message : "Unable to save feedback.");
    } finally {
      setFeedbackSubmitting(false);
    }
  }

  async function saveDraft() {
    if (!generated) return;
    setSaving(true); setError(""); setMessage("");
    try {
      const response = await fetch("/api/content-drafts", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ brandId, platform, contentType, topic: topic || "Untitled topic", sourceContent, ...generated }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to save draft.");
      setMessage("Draft saved.");
      await loadDrafts();
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to save draft."); }
    finally { setSaving(false); }
  }

  return (
    <main className="bm-brand-detail-page min-h-[calc(100vh-4.25rem)] bg-[radial-gradient(circle_at_78%_0%,rgba(124,58,237,.12),transparent_30rem),radial-gradient(circle_at_10%_20%,rgba(34,211,238,.05),transparent_25rem)] px-4 py-6 text-white sm:px-6 lg:px-8 lg:py-8">
      <div className="mx-auto max-w-[1480px]">
        <div className="bm-brand-detail-hero flex flex-col justify-between gap-5 rounded-[28px] border border-white/[0.08] bg-[linear-gradient(135deg,rgba(124,58,237,.15),rgba(255,255,255,.025)_52%,rgba(34,211,238,.06))] p-6 shadow-[0_26px_80px_rgba(0,0,0,.18)] sm:flex-row sm:p-8">
          <div><Link href={`/dashboard/brands/${brandId}`} className="text-xs font-semibold text-white/35 transition hover:text-white/70">← Brand Brain</Link><h1 className="mt-2 text-3xl font-semibold tracking-[-0.045em] sm:text-4xl">Content Studio</h1><p className="mt-3 text-sm leading-6 text-white/40">Create brand-safe content from approved Brand Brain context.</p></div>
          <Link href={`/dashboard/brands/${brandId}/social-accounts`} className="rounded-xl border border-white/[0.09] bg-white/[0.04] px-4 py-2 text-sm font-semibold text-white/70 transition hover:bg-white/[0.08] hover:text-white">Social Accounts</Link>
        </div>

        <div className="mt-6 grid gap-5 lg:grid-cols-[1fr_1fr]">
          <section className="rounded-[24px] border border-white/[0.08] bg-white/[0.025] p-6 shadow-[0_20px_60px_rgba(0,0,0,.13)]">
            <h2 className="text-lg font-semibold text-white/90">Create content</h2>
            <div className="mt-5 grid gap-4">
              <label className="grid gap-2 text-sm font-medium">Platform<select value={platform} onChange={e => setPlatform(e.target.value as typeof platform)} className="rounded-xl border border-white/[0.09] bg-white/[0.035] px-3.5 py-3 text-sm text-white outline-none transition focus:border-violet-300/40 focus:bg-white/[0.05]">{platforms.map(p => <option key={p} value={p}>{p === "multi-platform" ? "Multi-platform" : p[0].toUpperCase() + p.slice(1)}</option>)}</select></label>
              <label className="grid gap-2 text-sm font-medium">Content type<select value={contentType} onChange={e => setContentType(e.target.value)} className="rounded-lg border px-3 py-2"><option>social post</option><option>educational post</option><option>promotional post</option><option>engagement post</option><option>announcement</option></select></label>
              <label className="grid gap-2 text-sm font-medium">Topic / objective<input value={topic} onChange={e => setTopic(e.target.value)} className="rounded-lg border px-3 py-2" placeholder="What should this content communicate?" /></label>
              <label className="grid gap-2 text-sm font-medium">Source material<textarea value={sourceContent} onChange={e => setSourceContent(e.target.value)} className="min-h-44 rounded-xl border border-white/[0.09] bg-white/[0.035] px-3.5 py-3 text-sm text-white outline-none placeholder:text-white/20 transition focus:border-violet-300/40 focus:bg-white/[0.05]" placeholder="Paste the approved source material, campaign idea, article, or discovery finding..." /></label>
              <button disabled={loading || !sourceContent.trim()} onClick={generate} className="rounded-xl bg-white px-5 py-3 text-sm font-bold text-zinc-950 transition hover:bg-zinc-100 disabled:opacity-50">{loading ? "Generating…" : "Generate content"}</button>
              {error && <p className="rounded-xl border border-red-300/15 bg-red-400/[0.07] p-3 text-sm text-red-200">{error}</p>}
              {message && <p className="rounded-xl border border-emerald-300/15 bg-emerald-400/[0.07] p-3 text-sm text-emerald-200">{message}</p>}
            </div>
          </section>

          <section className="rounded-2xl border bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between"><h2 className="text-lg font-semibold">Generated draft</h2>{generated && <button onClick={saveDraft} disabled={saving} className="rounded-xl border border-white/[0.09] bg-white/[0.04] px-4 py-2 text-sm font-semibold text-white/70 transition hover:bg-white/[0.08] hover:text-white disabled:opacity-50">{saving ? "Saving…" : "Save draft"}</button>}</div>
            {!generated ? <div className="mt-8 rounded-2xl border border-dashed border-white/10 bg-white/[0.02] p-8 text-center text-sm text-white/30">Your generated content will appear here.</div> : <div className="mt-5 space-y-5"><input value={generated.title} onChange={e => setGenerated({ ...generated, title: e.target.value })} className="w-full rounded-xl border border-white/[0.09] bg-white/[0.035] px-3.5 py-3 text-lg font-semibold text-white outline-none transition focus:border-violet-300/40" /><textarea value={generated.caption} onChange={e => setGenerated({ ...generated, caption: e.target.value })} className="min-h-64 w-full rounded-xl border border-white/[0.09] bg-white/[0.035] px-3.5 py-3 leading-7 text-white outline-none transition focus:border-violet-300/40" /> <div><p className="text-sm font-semibold text-white/60">Hashtags</p><input value={generated.hashtags.join(" ")} onChange={e => setGenerated({ ...generated, hashtags: e.target.value.split(/\s+/).filter(Boolean) })} className="mt-2 w-full rounded-xl border border-white/[0.09] bg-white/[0.035] px-3.5 py-3 text-sm text-white outline-none focus:border-violet-300/40" /></div><div className="rounded-xl border border-white/[0.07] bg-white/[0.025] p-4 text-sm leading-6 text-white/40"><span className="font-semibold">AI rationale:</span> {generated.rationale}</div><div className="rounded-xl border border-violet-300/15 bg-violet-300/[0.04] p-4"><h3 className="text-sm font-semibold text-white/80">Teach BrandMind</h3><p className="mt-1 text-xs leading-5 text-white/40">Tell BrandMind what to improve. Feedback guides style; approved Brand Brain facts remain authoritative.</p><textarea value={feedbackText} onChange={e => setFeedbackText(e.target.value)} maxLength={2000} placeholder="Example: Make the opening more direct and use fewer hashtags." className="mt-3 min-h-24 w-full rounded-xl border border-white/[0.09] bg-white/[0.035] px-3.5 py-3 text-sm leading-6 text-white outline-none focus:border-violet-300/40" /><div className="mt-3 flex flex-wrap items-center justify-between gap-3"><span className="text-xs text-white/30">{feedbackText.length}/2000 characters</span><button onClick={submitFeedback} disabled={feedbackSubmitting || !feedbackText.trim()} className="rounded-xl bg-violet-300 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-violet-200 disabled:opacity-50">{feedbackSubmitting ? "Saving feedback…" : "Save feedback"}</button></div>{feedbackMessage && <p role="status" className="mt-3 text-sm text-white/60">{feedbackMessage}</p>}</div></div>}
          </section>
        </div>

        <section className="mt-5 rounded-[24px] border border-white/[0.08] bg-white/[0.025] p-6 shadow-[0_20px_60px_rgba(0,0,0,.13)]"><h2 className="text-lg font-semibold">Saved drafts</h2>{drafts.length === 0 ? <p className="mt-4 text-sm text-white/30">No drafts saved yet.</p> : <div className="mt-4 grid gap-3">{drafts.map(d => <article key={d.id} className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-4"><div className="flex items-center justify-between gap-3"><h3 className="font-semibold text-white/80">{d.title || d.topic}</h3><span className="text-[10px] uppercase tracking-[0.14em] text-white/25">{d.platform}</span></div><p className="mt-2 line-clamp-3 whitespace-pre-wrap text-sm leading-6 text-white/45">{d.caption}</p></article>)}</div>}</section>
      </div>
    </main>
  );
}
