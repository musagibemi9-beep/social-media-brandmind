"use client";

import { useState } from "react";

export default function ContentStudioPage() {
  const [brandId, setBrandId] = useState("");
  const [source, setSource] = useState("");
  const [platform, setPlatform] = useState("multi-platform");
  const [objective, setObjective] = useState("Create a useful social post");
  const [result, setResult] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function generate() {
    setLoading(true); setError(""); setResult("");
    try {
      const response = await fetch("/api/ai/generate", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ brandId, source, platform, objective }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Generation failed.");
      setResult(data.text);
    } catch (e) { setError(e instanceof Error ? e.message : "Generation failed."); }
    finally { setLoading(false); }
  }

  return <main className="mx-auto max-w-4xl space-y-6 p-6">
    <header><p className="text-sm font-medium text-slate-500">BrandMind</p><h1 className="text-3xl font-bold">AI Content Studio</h1><p className="mt-2 text-slate-600">Generate content grounded in approved Brand Brain knowledge.</p></header>
    <section className="space-y-4 rounded-2xl border bg-white p-6 shadow-sm">
      <label className="block"><span className="text-sm font-medium">Brand ID</span><input value={brandId} onChange={e => setBrandId(e.target.value)} className="mt-1 w-full rounded-lg border p-3" placeholder="Brand ID" /></label>
      <label className="block"><span className="text-sm font-medium">Source material</span><textarea value={source} onChange={e => setSource(e.target.value)} className="mt-1 min-h-40 w-full rounded-lg border p-3" placeholder="Paste a discovery, article, idea, or source here..." /></label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label><span className="text-sm font-medium">Platform</span><select value={platform} onChange={e => setPlatform(e.target.value)} className="mt-1 w-full rounded-lg border p-3"><option>multi-platform</option><option>Facebook</option><option>Instagram</option><option>LinkedIn</option><option>Bluesky</option></select></label>
        <label><span className="text-sm font-medium">Objective</span><input value={objective} onChange={e => setObjective(e.target.value)} className="mt-1 w-full rounded-lg border p-3" /></label>
      </div>
      <button disabled={loading || !brandId || !source.trim()} onClick={generate} className="rounded-lg bg-black px-5 py-3 font-semibold text-white disabled:opacity-50">{loading ? "Generating…" : "Generate with Gemini"}</button>
      {error && <p className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
    </section>
    {result && <section className="rounded-2xl border bg-white p-6 shadow-sm"><h2 className="text-xl font-semibold">Generated draft</h2><pre className="mt-4 whitespace-pre-wrap font-sans leading-7">{result}</pre></section>}
  </main>;
}
