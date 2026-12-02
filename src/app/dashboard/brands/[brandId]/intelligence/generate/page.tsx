"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
type ContentPlatform = "facebook" | "instagram" | "linkedin" | "bluesky";
type GeneratedContent = { title: string; caption: string; hashtags: string[]; rationale: string };

const platforms: ContentPlatform[] = ["facebook", "instagram", "linkedin", "bluesky"];

export default function IntelligenceGeneratePage({ params }: { params: Promise<{ brandId: string }> }) {
  const [brandId, setBrandId] = useState<string | null>(null);
  const [sourceContent, setSourceContent] = useState("");
  const [sourceTitle, setSourceTitle] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [platform, setPlatform] = useState<ContentPlatform>("linkedin");
  const [objective, setObjective] = useState("Educate and engage");
  const [format, setFormat] = useState("Social post");
  const [result, setResult] = useState<GeneratedContent | null>(null);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let active = true;
    void params.then(({ brandId: id }) => {
      if (active) setBrandId(id);
    });
    return () => { active = false; };
  }, [params]);

  async function generate() {
    if (!brandId || !sourceContent.trim()) return;
    setLoading(true);
    setError(null);
    setResult(null);
    setProgress("Loading approved Brand Brain context…");
    try {
      const contextResponse = await fetch("/api/ai/decision", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ brandId, mode: "context" }),
      });
      const contextPayload = await contextResponse.json() as { knownContext?: Record<string, unknown>; error?: string };
      if (!contextResponse.ok || !contextPayload.knownContext) {
        throw new Error(contextPayload.error || "Approved brand context could not be loaded.");
      }

      const generated = await new Promise<GeneratedContent>((resolve, reject) => {
        const worker = new Worker("/ai/local-reasoner.worker.js", { type: "module" });
        let settled = false;
        const finish = (callback: () => void) => {
          if (settled) return;
          settled = true;
          worker.terminate();
          callback();
        };
        worker.onmessage = (event: MessageEvent<{
          type: "progress" | "content_result" | "result" | "error";
          message?: string;
          result?: GeneratedContent;
        }>) => {
          const message = event.data;
          if (message.type === "progress") {
            setProgress(message.message || "The local model is working…");
          } else if (message.type === "content_result" && message.result) {
            finish(() => resolve(message.result as GeneratedContent));
          } else if (message.type === "error") {
            finish(() => reject(new Error(message.message || "Local content generation failed.")));
          } else {
            finish(() => reject(new Error("The local model returned an unexpected response.")));
          }
        };
        worker.onerror = () => finish(() => reject(new Error("The local AI worker could not run. Check browser compatibility and reload ARSTARCOM.")));
        worker.postMessage({
          task: "generate_content",
          input: { sourceTitle, sourceContent, sourceUrl, platform, objective, format },
          knownContext: contextPayload.knownContext,
        });
      });
      setResult(generated);
      setProgress("Draft generated on this device. Review the content before publishing.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Local content generation failed.");
      setProgress("");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="mx-auto max-w-5xl space-y-8 p-6">
      <div>
        <Link href={brandId ? `/dashboard/brands/${brandId}/intelligence` : "/dashboard/brands"} className="text-sm underline">← Website Intelligence</Link>
        <h1 className="mt-3 text-3xl font-bold">AI Content Generator</h1>
        <p className="mt-2 text-sm text-zinc-600">Generate from approved Brand Brain context and the selected source.</p>
      </div>

      <section className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-4 rounded-2xl border p-5">
          <h2 className="text-xl font-semibold">Source</h2>
          <input className="w-full rounded-lg border p-3" placeholder="Source title" value={sourceTitle} onChange={e => setSourceTitle(e.target.value)} />
          <input className="w-full rounded-lg border p-3" placeholder="Source URL" value={sourceUrl} onChange={e => setSourceUrl(e.target.value)} />
          <textarea className="min-h-64 w-full rounded-lg border p-3" placeholder="Paste or enter approved source content" value={sourceContent} onChange={e => setSourceContent(e.target.value)} />
        </div>
        <div className="space-y-4 rounded-2xl border p-5">
          <h2 className="text-xl font-semibold">Generation</h2>
          <label className="block text-sm">Platform<select className="mt-1 w-full rounded-lg border p-3" value={platform} onChange={e => setPlatform(e.target.value as ContentPlatform)}>{platforms.map(p => <option key={p}>{p}</option>)}</select></label>
          <label className="block text-sm">Objective<select className="mt-1 w-full rounded-lg border p-3" value={objective} onChange={e => setObjective(e.target.value)}><option>Educate and engage</option><option>Promote</option><option>Build awareness</option><option>Drive action</option></select></label>
          <label className="block text-sm">Format<select className="mt-1 w-full rounded-lg border p-3" value={format} onChange={e => setFormat(e.target.value)}><option>Social post</option><option>Quote post</option><option>Carousel idea</option><option>Content series idea</option></select></label>
          <button disabled={loading || !sourceContent.trim()} onClick={generate} className="w-full rounded-lg bg-black px-4 py-3 font-semibold text-white disabled:opacity-50">{loading ? "Generating locally…" : "Generate with local AI"}</button>
          {progress && <p aria-live="polite" className="text-sm text-zinc-500">{progress}</p>}
          {error && <p role="alert" className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        </div>
      </section>

      {result && <section className="space-y-4 rounded-2xl border p-6">
        <div className="flex items-center justify-between gap-4"><h2 className="text-xl font-semibold">Generated draft</h2><span className="rounded-full border px-3 py-1 text-xs">Brand Brain grounded</span></div>
        <h3 className="text-lg font-semibold">{result.title}</h3>
        <div className="whitespace-pre-wrap rounded-xl bg-zinc-50 p-5">{result.caption}</div>
        <div className="flex flex-wrap gap-2">{result.hashtags.map(tag => <span key={tag} className="rounded-full border px-3 py-1 text-sm">{tag}</span>)}</div>
        <p className="text-sm text-zinc-600">{result.rationale}</p>
      </section>}
    </main>
  );
}
