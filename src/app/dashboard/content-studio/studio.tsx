"use client";

import { useMemo, useState } from "react";
import Link from "next/link";

type Brand = { id: string; name: string; websiteUrl: string | null };
type Account = { id: string; brand_id: string; platform: string; account_name: string | null; username: string | null; status: string };
type Result = { title: string; caption: string; hashtags: string[]; rationale: string };
const platforms = ["facebook", "instagram", "linkedin", "bluesky"] as const;
const formats = ["social-post", "carousel", "short-video-script", "story", "announcement"];

export default function ContentStudio({ brands, accounts }: { brands: Brand[]; accounts: Account[] }) {
  const [brandId, setBrandId] = useState(brands[0]?.id ?? "");
  const [sourceContent, setSourceContent] = useState("");
  const [sourceTitle, setSourceTitle] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [platform, setPlatform] = useState<(typeof platforms)[number]>("linkedin");
  const [format, setFormat] = useState("social-post");
  const [objective, setObjective] = useState("Educate and build trust");
  const [result, setResult] = useState<Result | null>(null);
  const [savedId, setSavedId] = useState<string | null>(null);
  const [selectedAccounts, setSelectedAccounts] = useState<string[]>([]);
  const [scheduleAt, setScheduleAt] = useState("");
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(false);
  const selectedBrand = useMemo(() => brands.find((b) => b.id === brandId), [brands, brandId]);
  const brandAccounts = useMemo(() => accounts.filter((a) => a.brand_id === brandId), [accounts, brandId]);

  function toggleAccount(id: string) { setSelectedAccounts((current) => current.includes(id) ? current.filter((x) => x !== id) : [...current, id]); }
  async function generate() {
    setLoading(true); setStatus(""); setSavedId(null);
    try {
      const response = await fetch("/api/ai/generate", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ brandId, sourceTitle, sourceContent, sourceUrl: sourceUrl || null, platform, format, objective }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Generation failed.");
      setResult(data.result);
    } catch (error) { setStatus(error instanceof Error ? error.message : "Generation failed."); }
    finally { setLoading(false); }
  }
  async function saveDraft() {
    if (!result) return;
    setLoading(true); setStatus("");
    try {
      const response = await fetch("/api/content", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ brandId, title: result.title, caption: result.caption, hashtags: result.hashtags, platform, format, objective, sourceContent, sourceUrl: sourceUrl || null, rationale: result.rationale }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Save failed.");
      setSavedId(data.item.id); setStatus("Saved to Content Library.");
    } catch (error) { setStatus(error instanceof Error ? error.message : "Save failed."); }
    finally { setLoading(false); }
  }
  async function schedule() {
    if (!result) return;
    if (!selectedAccounts.length) { setStatus("Select at least one connected destination."); return; }
    if (!scheduleAt) { setStatus("Choose a publishing time."); return; }
    setLoading(true); setStatus("");
    try {
      let contentId = savedId;
      if (!contentId) {
        const saveResponse = await fetch("/api/content", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ brandId, title: result.title, caption: result.caption, hashtags: result.hashtags, platform, format, objective, sourceContent, sourceUrl: sourceUrl || null, rationale: result.rationale }) });
        const saveData = await saveResponse.json();
        if (!saveResponse.ok) throw new Error(saveData.error || "Unable to save content.");
        contentId = saveData.item.id; setSavedId(contentId);
      }
      const response = await fetch("/api/content-targets", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ contentId, socialAccountIds: selectedAccounts, scheduledAt: new Date(scheduleAt).toISOString() }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Scheduling failed.");
      setStatus("Scheduled. BrandMind will publish it automatically.");
    } catch (error) { setStatus(error instanceof Error ? error.message : "Scheduling failed."); }
    finally { setLoading(false); }
  }

  if (!brands.length) return <main className="min-h-screen bg-zinc-50 p-8"><div className="mx-auto max-w-3xl rounded-2xl border bg-white p-8"><h1 className="text-2xl font-bold">Create</h1><p className="mt-2 text-zinc-600">Create a brand first so BrandMind has approved context for content.</p><Link href="/dashboard/brands" className="mt-5 inline-block rounded-lg bg-zinc-900 px-4 py-2 text-sm font-semibold text-white">Create brand</Link></div></main>;

  return <main className="min-h-screen bg-zinc-50 px-4 py-6 text-zinc-900 sm:px-6 lg:px-8"><div className="mx-auto max-w-7xl">
    <div className="flex flex-col justify-between gap-4 border-b pb-6 sm:flex-row sm:items-end"><div><Link href="/dashboard" className="text-sm text-zinc-500">← Overview</Link><h1 className="mt-2 text-3xl font-bold">Create</h1><p className="mt-1 text-zinc-600">One workspace from brand intelligence to ready-to-publish content.</p></div><Link href="/dashboard/content" className="rounded-lg border bg-white px-4 py-2 text-sm font-semibold">Content Library</Link></div>
    <div className="mt-6 grid gap-6 lg:grid-cols-[360px_1fr]">
      <section className="rounded-2xl border bg-white p-5 shadow-sm"><h2 className="font-semibold">Content brief</h2><div className="mt-4 grid gap-4">
        <label className="grid gap-1.5 text-sm font-medium">Brand<select value={brandId} onChange={e => { setBrandId(e.target.value); setSelectedAccounts([]); }} className="rounded-lg border p-2.5">{brands.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
        {selectedBrand?.websiteUrl && <p className="-mt-2 truncate text-xs text-zinc-500">{selectedBrand.websiteUrl}</p>}
        <label className="grid gap-1.5 text-sm font-medium">Source title<input value={sourceTitle} onChange={e => setSourceTitle(e.target.value)} className="rounded-lg border p-2.5" placeholder="Campaign, article, announcement..." /></label>
        <label className="grid gap-1.5 text-sm font-medium">Source / idea<textarea value={sourceContent} onChange={e => setSourceContent(e.target.value)} className="min-h-40 rounded-lg border p-2.5" placeholder="Give BrandMind the source material or idea..." /></label>
        <label className="grid gap-1.5 text-sm font-medium">Source URL<input value={sourceUrl} onChange={e => setSourceUrl(e.target.value)} className="rounded-lg border p-2.5" placeholder="https://..." /></label>
        <div className="grid grid-cols-2 gap-3"><label className="grid gap-1.5 text-sm font-medium">Platform<select value={platform} onChange={e => setPlatform(e.target.value as typeof platform)} className="rounded-lg border p-2.5 capitalize">{platforms.map(p => <option key={p} value={p}>{p}</option>)}</select></label><label className="grid gap-1.5 text-sm font-medium">Format<select value={format} onChange={e => setFormat(e.target.value)} className="rounded-lg border p-2.5">{formats.map(f => <option key={f} value={f}>{f.replaceAll("-", " ")}</option>)}</select></label></div>
        <label className="grid gap-1.5 text-sm font-medium">Objective<input value={objective} onChange={e => setObjective(e.target.value)} className="rounded-lg border p-2.5" /></label>
        <button onClick={generate} disabled={loading || !brandId || !sourceContent.trim()} className="rounded-lg bg-zinc-900 px-4 py-3 text-sm font-semibold text-white disabled:opacity-50">{loading ? "Working…" : "Generate content"}</button>
      </div></section>
      <section className="rounded-2xl border bg-white p-5 shadow-sm">{!result ? <div className="flex min-h-[620px] items-center justify-center text-center"><div><div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-zinc-100 text-2xl">✦</div><h2 className="mt-4 text-xl font-semibold">Your content workspace</h2><p className="mt-2 max-w-md text-sm leading-6 text-zinc-500">Approved Brand Brain context powers the draft. Review it here before saving or scheduling.</p></div></div> : <div>
        <div className="flex flex-col justify-between gap-3 border-b pb-5 sm:flex-row sm:items-center"><div><p className="text-xs font-semibold uppercase tracking-wide text-zinc-500">{platform} · {format.replaceAll("-", " ")}</p><input value={result.title} onChange={e => setResult({ ...result, title: e.target.value })} className="mt-1 w-full border-0 p-0 text-2xl font-bold outline-none" /></div><div className="flex gap-2"><button onClick={generate} disabled={loading} className="rounded-lg border px-3 py-2 text-sm font-semibold">Regenerate</button><button onClick={saveDraft} disabled={loading || !!savedId} className="rounded-lg bg-zinc-900 px-3 py-2 text-sm font-semibold text-white">{savedId ? "Saved" : "Save draft"}</button></div></div>
        <div className="mt-6 grid gap-6 xl:grid-cols-[1fr_300px]"><div><label className="text-xs font-semibold uppercase tracking-wide text-zinc-500">Caption</label><textarea value={result.caption} onChange={e => setResult({ ...result, caption: e.target.value })} className="mt-2 min-h-72 w-full rounded-xl border p-4 leading-7" /><label className="mt-5 block text-xs font-semibold uppercase tracking-wide text-zinc-500">Hashtags</label><div className="mt-2 flex flex-wrap gap-2">{result.hashtags.map((tag, i) => <span key={i} className="rounded-full bg-zinc-100 px-3 py-1 text-sm">{tag}</span>)}</div>
          <div className="mt-7 rounded-xl border bg-zinc-50 p-4"><div className="flex items-center justify-between"><div><h3 className="font-semibold">Publishing</h3><p className="mt-1 text-xs text-zinc-500">Select connected destinations.</p></div><Link href="/dashboard/social-accounts" className="text-xs font-semibold">Manage</Link></div><div className="mt-3 grid gap-2">{brandAccounts.length ? brandAccounts.map(account => <label key={account.id} className="flex cursor-pointer items-center gap-3 rounded-lg border bg-white p-3"><input type="checkbox" checked={selectedAccounts.includes(account.id)} onChange={() => toggleAccount(account.id)} /><span className="text-sm font-medium capitalize">{account.platform}</span><span className="ml-auto text-xs text-zinc-500">{account.account_name || account.username || "Account"}</span></label>) : <p className="rounded-lg bg-white p-3 text-xs text-zinc-500">No connected destinations for this brand.</p>}</div><div className="mt-4 grid gap-2"><label className="text-xs font-semibold uppercase tracking-wide text-zinc-500">Schedule time</label><input type="datetime-local" value={scheduleAt} onChange={e => setScheduleAt(e.target.value)} className="rounded-lg border bg-white p-2.5 text-sm" /><button onClick={schedule} disabled={loading || !selectedAccounts.length || !scheduleAt} className="rounded-lg bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">Schedule publishing</button></div></div>
        </div><aside className="rounded-xl bg-zinc-50 p-4"><h3 className="font-semibold">Brand grounding</h3><p className="mt-2 text-sm leading-6 text-zinc-600">{result.rationale}</p><div className="mt-5 border-t pt-4"><p className="text-xs uppercase tracking-wide text-zinc-500">Source</p><p className="mt-1 break-words text-sm">{sourceTitle || "Provided idea"}</p>{sourceUrl && <a href={sourceUrl} target="_blank" rel="noreferrer" className="mt-1 block truncate text-xs text-zinc-500">{sourceUrl}</a>}</div></aside></div>
        {status && <p className="mt-5 rounded-lg bg-zinc-100 p-3 text-sm text-zinc-700">{status}</p>}
      </div>}</section>
    </div></div></main>;
}
