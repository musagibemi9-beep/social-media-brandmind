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

  async function loadDrafts() {
    const response = await fetch(`/api/content-drafts?brandId=${encodeURIComponent(brandId)}`);
    const data = await response.json();
    if (response.ok) setDrafts(data.drafts ?? []);
  }

  useEffect(() => { void loadDrafts(); }, [brandId]);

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
    <main className="min-h-screen bg-zinc-50 px-6 py-10 text-zinc-900">
      <div className="mx-auto max-w-6xl">
        <div className="flex items-center justify-between gap-4">
          <div><Link href={`/dashboard/brands/${brandId}`} className="text-sm text-zinc-500">← Brand Brain</Link><h1 className="mt-2 text-3xl font-semibold">Content Studio</h1><p className="mt-1 text-zinc-600">Create brand-safe content from approved Brand Brain context.</p></div>
          <Link href={`/dashboard/brands/${brandId}/social-accounts`} className="rounded-lg border bg-white px-4 py-2 text-sm font-semibold">Social Accounts</Link>
        </div>

        <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_1fr]">
          <section className="rounded-2xl border bg-white p-6 shadow-sm">
            <h2 className="text-lg font-semibold">Create content</h2>
            <div className="mt-5 grid gap-4">
              <label className="grid gap-2 text-sm font-medium">Platform<select value={platform} onChange={e => setPlatform(e.target.value as typeof platform)} className="rounded-lg border px-3 py-2">{platforms.map(p => <option key={p} value={p}>{p === "multi-platform" ? "Multi-platform" : p[0].toUpperCase() + p.slice(1)}</option>)}</select></label>
              <label className="grid gap-2 text-sm font-medium">Content type<select value={contentType} onChange={e => setContentType(e.target.value)} className="rounded-lg border px-3 py-2"><option>social post</option><option>educational post</option><option>promotional post</option><option>engagement post</option><option>announcement</option></select></label>
              <label className="grid gap-2 text-sm font-medium">Topic / objective<input value={topic} onChange={e => setTopic(e.target.value)} className="rounded-lg border px-3 py-2" placeholder="What should this content communicate?" /></label>
              <label className="grid gap-2 text-sm font-medium">Source material<textarea value={sourceContent} onChange={e => setSourceContent(e.target.value)} className="min-h-44 rounded-lg border px-3 py-3" placeholder="Paste the approved source material, campaign idea, article, or discovery finding..." /></label>
              <button disabled={loading || !sourceContent.trim()} onClick={generate} className="rounded-lg bg-zinc-900 px-5 py-3 font-semibold text-white disabled:opacity-50">{loading ? "Generating…" : "Generate content"}</button>
              {error && <p className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
              {message && <p className="rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-700">{message}</p>}
            </div>
          </section>

          <section className="rounded-2xl border bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between"><h2 className="text-lg font-semibold">Generated draft</h2>{generated && <button onClick={saveDraft} disabled={saving} className="rounded-lg border px-4 py-2 text-sm font-semibold disabled:opacity-50">{saving ? "Saving…" : "Save draft"}</button>}</div>
            {!generated ? <div className="mt-8 rounded-xl border border-dashed p-8 text-center text-sm text-zinc-500">Your generated content will appear here.</div> : <div className="mt-5 space-y-5"><input value={generated.title} onChange={e => setGenerated({ ...generated, title: e.target.value })} className="w-full rounded-lg border px-3 py-2 text-lg font-semibold" /><textarea value={generated.caption} onChange={e => setGenerated({ ...generated, caption: e.target.value })} className="min-h-64 w-full rounded-lg border px-3 py-3 leading-7" /> <div><p className="text-sm font-medium">Hashtags</p><input value={generated.hashtags.join(" ")} onChange={e => setGenerated({ ...generated, hashtags: e.target.value.split(/\s+/).filter(Boolean) })} className="mt-2 w-full rounded-lg border px-3 py-2" /></div><div className="rounded-lg bg-zinc-50 p-4 text-sm text-zinc-600"><span className="font-semibold">AI rationale:</span> {generated.rationale}</div></div>}
          </section>
        </div>

        <section className="mt-6 rounded-2xl border bg-white p-6 shadow-sm"><h2 className="text-lg font-semibold">Saved drafts</h2>{drafts.length === 0 ? <p className="mt-4 text-sm text-zinc-500">No drafts saved yet.</p> : <div className="mt-4 grid gap-3">{drafts.map(d => <article key={d.id} className="rounded-xl border p-4"><div className="flex items-center justify-between gap-3"><h3 className="font-semibold">{d.title || d.topic}</h3><span className="text-xs uppercase text-zinc-500">{d.platform}</span></div><p className="mt-2 line-clamp-3 whitespace-pre-wrap text-sm text-zinc-600">{d.caption}</p></article>)}</div>}</section>
      </div>
    </main>
  );
}
