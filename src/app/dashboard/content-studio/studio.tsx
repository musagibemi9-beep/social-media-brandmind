"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";

type Brand = { id: string; name: string; websiteUrl: string | null };
type Account = { id: string; brand_id: string; platform: string; account_name: string | null; username: string | null; status: string };
type Generated = { title: string; caption: string; hashtags: string[]; rationale: string };
type Media = { url: string; previewUrl?: string; name: string; size: number; status: "uploading" | "uploaded" | "failed"; error?: string };

const platforms = ["tiktok", "instagram", "facebook", "linkedin", "x", "pinterest", "bluesky"] as const;

const platformLabel: Record<string, string> = {
  facebook: "Facebook",
  instagram: "Instagram",
  linkedin: "LinkedIn",
  x: "X",
  pinterest: "Pinterest",
  bluesky: "Bluesky",
};

export default function ContentStudio({ brands, accounts }: { brands: Brand[]; accounts: Account[] }) {
  const [brandId, setBrandId] = useState(brands[0]?.id ?? "");
  const [title, setTitle] = useState("");
  const [caption, setCaption] = useState("");
  const [hashtags, setHashtags] = useState("");
  const [sourceContent, setSourceContent] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [publishedLink, setPublishedLink] = useState("");
  const [scheduleAt, setScheduleAt] = useState("");
  const [objective, setObjective] = useState("Educate and build trust");
  const [aiPlatform, setAiPlatform] = useState<(typeof platforms)[number]>("linkedin");
  const [media, setMedia] = useState<Media[]>([]);
  const [selectedAccounts, setSelectedAccounts] = useState<string[]>([]);
  const [status, setStatus] = useState("");
  const [publishingResults, setPublishingResults] = useState<Array<{ platform: string; accountName: string; status: string; error?: string }> | null>(null);
  const [loading, setLoading] = useState(false);
  const [draftId, setDraftId] = useState<string | null>(null);
  const [autoSaveState, setAutoSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const hydrated = useRef(false);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const contentId = new URLSearchParams(window.location.search).get("contentId");
    if (!contentId) {
      hydrated.current = true;
      return;
    }
    (async () => {
      try {
        const response = await fetch(`/api/content?contentId=${contentId}`);
        const data = await response.json();
        if (!response.ok || !data.item) throw new Error(data.error || "Draft not found.");
        const item = data.item;
        setDraftId(item.id);
        setBrandId(item.brand_id);
        const publishMode = new URLSearchParams(window.location.search).get("action") === "publish";
        if (publishMode) {
          setSelectedAccounts(accounts.filter((account) => account.brand_id === item.brand_id).map((account) => account.id));
          setStatus("Draft loaded and connected destinations selected. Review, then publish.");
        }
        setTitle(item.title ?? "");
        setCaption(item.caption ?? "");
        setHashtags(Array.isArray(item.hashtags) ? item.hashtags.join(" ") : "");
        setSourceContent(item.source_content ?? "");
        setSourceUrl(item.source_url ?? "");
        setScheduleAt(item.scheduled_at ? new Date(item.scheduled_at).toISOString().slice(0, 16) : "");
        setObjective(item.objective ?? "Educate and build trust");
        setMedia(Array.isArray(item.media_urls) ? item.media_urls.map((url: string) => ({ url: /^https?:\\/\\//i.test(url) ? url : "", previewUrl: url, name: "Saved media", size: 0, status: /^https?:\\/\\//i.test(url) ? "uploaded" as const : "failed" as const, error: /^https?:\\/\\//i.test(url) ? undefined : "This draft contains a temporary browser media URL. Re-upload the image before publishing." })) : []);
        setStatus("Draft loaded.");
      } catch (error) {
        setStatus(error instanceof Error ? error.message : "Could not load draft.");
      } finally {
        hydrated.current = true;
      }
    })();
  }, []);

  useEffect(() => {
    if (!hydrated.current || !brandId) return;
    const uploadedMedia = media.filter((item) => item.status === "uploaded" && /^https?:\\/\\//i.test(item.url));\n    const hasContent = Boolean(title.trim() || caption.trim() || sourceContent.trim() || uploadedMedia.length);\n    if (media.some((item) => item.status === "uploading")) return;
    if (!hasContent || loading) return;
    const timer = window.setTimeout(async () => {
      setAutoSaveState("saving");
      try {
        const payload = {
          contentId: draftId,
          brandId,
          title: title.trim() || "Untitled post",
          caption,
          hashtags: hashtags.split(/[\\s,]+/).filter(Boolean),
          platform: "multi-platform",
          format: "social-post",
          objective,
          sourceContent: sourceContent || null,
          sourceUrl: sourceUrl || null,
          mediaUrls: uploadedMedia.map((item) => item.url),
          status: "draft",
        };
        const response = await fetch("/api/content", {
          method: draftId ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(draftId ? payload : { ...payload, contentId: undefined }),
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Auto-save failed.");
        setDraftId(data.item.id);
        setAutoSaveState("saved");
      } catch {
        setAutoSaveState("error");
      }
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [brandId, title, caption, hashtags, sourceContent, sourceUrl, objective, media, draftId, loading]);

  const brandAccounts = useMemo(
    () => accounts.filter((a) => a.brand_id === brandId),
    [accounts, brandId],
  );

  const allSelected = brandAccounts.length > 0 && brandAccounts.every((a) => selectedAccounts.includes(a.id));

  function toggleAccount(id: string) {
    setSelectedAccounts((current) => current.includes(id) ? current.filter((x) => x !== id) : [...current, id]);
  }

  function selectAll() {
    setSelectedAccounts(allSelected ? [] : brandAccounts.map((a) => a.id));
  }

  async function uploadFiles(files: FileList | null) {
    if (!files?.length) return;
    setLoading(true);
    setStatus("Uploading media to Supabase Storage…");
    try {
      for (const file of Array.from(files)) {
        setMedia((current) => [...current, { url: "", previewUrl: URL.createObjectURL(file), name: file.name, size: file.size, status: "uploading" }]);
        const form = new FormData();
        form.append("file", file);
        form.append("brandId", brandId);
        const response = await fetch("/api/content-media", { method: "POST", body: form });
        const data = await response.json();
        if (!response.ok) {
          setMedia((current) => current.map((item) => item.name === file.name && item.status === "uploading" ? { ...item, status: "failed", error: data.error || "Media upload failed." } : item));
          throw new Error(data.error || "Media upload failed.");
        }
        setMedia((current) => current.map((item) => item.name === file.name && item.status === "uploading" ? { ...item, url: data.url, size: file.size, status: "uploaded" } : item));
      }
      setStatus("Media uploaded and stored in Supabase Storage.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Media upload failed.");
    } finally {
      setLoading(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  }

  function removeMedia(url: string) {
    setMedia((current) => current.filter((item) => item.url !== url && item.previewUrl !== url));
  }

  async function generate() {
    if (!sourceContent.trim()) {
      setStatus("Add an idea or source material before generating.");
      return;
    }
    setLoading(true);
    setStatus("BrandMind is generating…");
    try {
      const response = await fetch("/api/ai/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          brandId,
          sourceTitle: title,
          sourceContent,
          sourceUrl: sourceUrl || null,
          platform: aiPlatform,
          format: "social-post",
          objective,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Generation failed.");
      const result = data.result as Generated;
      setTitle(result.title);
      setCaption(result.caption);
      setHashtags(result.hashtags.join(" "));
      setStatus("Content generated. Review and edit before publishing.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Generation failed.");
    } finally {
      setLoading(false);
    }
  }

  async function publishEverywhere() {
    if (!brandId || !title.trim() || !caption.trim()) {
      setStatus("Title and caption are required.");
      return;
    }
    if (!selectedAccounts.length) {
      setStatus("Select at least one connected destination.");
      return;
    }
    if (media.some((item) => item.status === "uploading")) {
      setStatus("Wait for media upload to finish.");
      return;
    }
    if (media.some((item) => item.status === "failed" || !/^https?:\/\//i.test(item.url))) {
      setStatus("One or more media files are not stored yet. Re-upload the affected image before publishing.");
      return;
    }

    setLoading(true);
    setPublishingResults(null);
    setStatus("Publishing to selected destinations…");
    try {
      const response = await fetch("/api/publishing/publish-now", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contentId: draftId,
          brandId,
          title,
          caption,
          hashtags: hashtags.split(/[\s,]+/).map((tag) => tag.trim()).filter(Boolean),
          mediaUrls: media.filter((item) => item.status === "uploaded").map((item) => item.url),
          publishedLink: publishedLink || null,
          sourceContent: sourceContent || null,
          sourceUrl: sourceUrl || null,
          objective,
          socialAccountIds: selectedAccounts,
        }),
      });
      const data = await response.json();
      if (!response.ok && !data.results) throw new Error(data.error || "Publishing failed.");
      setPublishingResults(data.results ?? []);
      setDraftId(data.contentId ?? draftId);
      setAutoSaveState("saved");
      setStatus(`${data.published ?? 0} published · ${data.failed ?? 0} failed`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Publishing failed.");
    } finally {
      setLoading(false);
    }
  }

  async function scheduleContent() {
    if (!brandId || !title.trim() || !caption.trim()) { setStatus("Title and caption are required."); return; }
    if (!selectedAccounts.length) { setStatus("Select at least one destination."); return; }
    if (!scheduleAt) { setStatus("Choose a date and time."); return; }\n    if (media.some((item) => item.status !== "uploaded" || !/^https?:\\/\\//i.test(item.url))) { setStatus("All media must finish uploading before scheduling."); return; }
    const contentResponse = await fetch("/api/content", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ contentId: draftId, brandId, title, caption, hashtags: hashtags.split(/[\s,]+/).filter(Boolean), platform: "multi-platform", format: "social-post", objective, sourceContent: sourceContent || null, sourceUrl: sourceUrl || null, mediaUrls: media.filter((item) => item.status === "uploaded").map((item) => item.url), status: "scheduled", scheduledAt: new Date(scheduleAt).toISOString() }) });
    const contentData = await contentResponse.json();
    if (!contentResponse.ok) throw new Error(contentData.error || "Could not create content.");
    const targetResponse = await fetch("/api/content-targets", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ contentId: contentData.item.id, socialAccountIds: selectedAccounts, scheduledAt: new Date(scheduleAt).toISOString() }) });
    const targetData = await targetResponse.json();
    if (!targetResponse.ok) throw new Error(targetData.error || "Could not schedule content.");
    setAutoSaveState("saved");
    setStatus(`Scheduled for ${new Date(scheduleAt).toLocaleString()}.`);
  }

  async function saveDraft() {
    if (!title.trim() && !caption.trim() && !sourceContent.trim() && !media.length) {
      setStatus("Add some content before saving.");
      return;
    }
    setLoading(true);
    try {
      const payload = {
        contentId: draftId,
        brandId,
        title: title.trim() || "Untitled post",
        caption,
        hashtags: hashtags.split(/[\\s,]+/).filter(Boolean),
        platform: "multi-platform",
        format: "social-post",
        objective,
        sourceContent: sourceContent || null,
        sourceUrl: sourceUrl || null,
        mediaUrls: media.filter((item) => item.status === "uploaded").map((item) => item.url),
        status: "draft",
      };
      const response = await fetch("/api/content", {
        method: draftId ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(draftId ? payload : { ...payload, contentId: undefined }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Save failed.");
      setDraftId(data.item.id);
      setAutoSaveState("saved");
      setStatus("Saved to Content Library.");
    } catch (error) {
      setAutoSaveState("error");
      setStatus(error instanceof Error ? error.message : "Save failed.");
    } finally {
      setLoading(false);
    }
  }

  if (!brands.length) {
    return (
      <main className="min-h-screen bg-zinc-50 p-8">
        <div className="mx-auto max-w-3xl rounded-2xl border bg-white p-8">
          <h1 className="text-2xl font-bold">Create</h1>
          <p className="mt-2 text-zinc-600">Create a brand first so BrandMind has approved context for content.</p>
          <Link href="/dashboard/brands" className="mt-5 inline-block rounded-lg bg-zinc-900 px-4 py-2 text-sm font-semibold text-white">Create brand</Link>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-zinc-50 px-4 py-6 text-zinc-900 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl">
        <div className="flex flex-col justify-between gap-4 border-b pb-6 sm:flex-row sm:items-end">
          <div>
            <Link href="/dashboard" className="text-sm text-zinc-500">← Overview</Link>
            <h1 className="mt-2 text-3xl font-bold">Content Studio</h1>
            <p className="mt-1 text-zinc-600">Your workspace for creating, previewing, saving and publishing content.</p><div className="mt-2 flex items-center gap-2 text-xs text-zinc-500"><span className={`h-2 w-2 rounded-full ${autoSaveState === "saving" ? "bg-amber-400" : autoSaveState === "error" ? "bg-red-500" : autoSaveState === "saved" ? "bg-emerald-500" : "bg-zinc-300"}`} />{autoSaveState === "saving" ? "Saving draft…" : autoSaveState === "saved" ? "Draft saved automatically" : autoSaveState === "error" ? "Auto-save failed — changes remain on screen" : "Draft auto-save ready"}</div>
          </div>
          <Link href="/dashboard/content" className="rounded-lg border bg-white px-4 py-2 text-sm font-semibold">Content Library</Link>
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_360px]">
          <section className="rounded-2xl border bg-white p-5 shadow-sm">
            <div className="grid gap-5">
              <label className="grid gap-1.5 text-sm font-medium">
                Brand
                <select value={brandId} onChange={(e) => { setBrandId(e.target.value); setSelectedAccounts([]); }} className="rounded-lg border p-3">
                  {brands.map((brand) => <option key={brand.id} value={brand.id}>{brand.name}</option>)}
                </select>
              </label>

              <label className="grid gap-1.5 text-sm font-medium">
                Title
                <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Post title / internal name" className="rounded-lg border p-3" />
              </label>

              <label className="grid gap-1.5 text-sm font-medium">
                Caption
                <textarea value={caption} onChange={(e) => setCaption(e.target.value)} placeholder="Write your post…" className="min-h-56 rounded-xl border p-4 leading-7" />
              </label>

              <label className="grid gap-1.5 text-sm font-medium">
                Hashtags
                <input value={hashtags} onChange={(e) => setHashtags(e.target.value)} placeholder="#Brand #Campaign #Community" className="rounded-lg border p-3" />
              </label>

              <div className="rounded-xl border border-dashed bg-zinc-50 p-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="font-semibold">Media</p>
                    <p className="text-xs text-zinc-500">JPG, PNG or WebP · up to 10 MB each · stored in Supabase Storage</p>
                  </div>
                  <button type="button" onClick={() => fileInput.current?.click()} disabled={loading} className="rounded-lg border bg-white px-3 py-2 text-sm font-semibold">+ Add images</button>
                  <input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={(e) => uploadFiles(e.target.files)} />
                </div>
                {media.length > 0 && (
                  <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {media.map((item) => (
                      <div key={item.url} className="relative overflow-hidden rounded-xl border bg-white">
                        <img src={item.previewUrl || item.url} alt={item.name} className="aspect-square w-full object-cover" />
                        <button type="button" onClick={() => removeMedia(item.url || item.previewUrl || "")} className="absolute right-2 top-2 rounded-full bg-black/70 px-2 py-1 text-xs text-white">Remove</button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <label className="grid gap-1.5 text-sm font-medium">
                Link to publish
                <input value={publishedLink} onChange={(e) => setPublishedLink(e.target.value)} placeholder="https://example.com/your-story" className="rounded-lg border p-3" />
                <span className="text-xs font-normal text-zinc-500">This is the link that will be included in the published post. It is separate from source material.</span>
              </label>

              <div className="rounded-xl border bg-zinc-50 p-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                  <label className="grid flex-1 gap-1.5 text-sm font-medium">
                    Source / idea for AI
                    <textarea value={sourceContent} onChange={(e) => setSourceContent(e.target.value)} placeholder="Give BrandMind the facts, idea or source material…" className="min-h-28 rounded-lg border bg-white p-3" />
                  </label>
                  <div className="grid gap-2">
                    <label className="text-xs font-semibold uppercase tracking-wide text-zinc-500">AI style</label>
                    <select value={aiPlatform} onChange={(e) => setAiPlatform(e.target.value as typeof aiPlatform)} className="rounded-lg border bg-white p-2.5 capitalize">
                      {platforms.map((platform) => <option key={platform} value={platform}>{platformLabel[platform]}</option>)}
                    </select>
                    <button onClick={generate} disabled={loading || !sourceContent.trim()} className="rounded-lg bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{loading ? "Working…" : "Generate with Brand Brain"}</button>
                  </div>
                </div>
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  <input value={sourceUrl} onChange={(e) => setSourceUrl(e.target.value)} placeholder="Source URL (optional)" className="rounded-lg border bg-white p-2.5 text-sm" />
                  <input value={objective} onChange={(e) => setObjective(e.target.value)} placeholder="Objective" className="rounded-lg border bg-white p-2.5 text-sm" />
                </div>
              </div>
            </div>
          </section>

          <aside className="h-fit space-y-5 lg:sticky lg:top-6">
            <section className="rounded-2xl border bg-white p-5 shadow-sm">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-semibold">Publish to</h2>
                  <p className="mt-1 text-xs text-zinc-500">Select where this content should go.</p>
                </div>
                <button type="button" onClick={selectAll} disabled={!brandAccounts.length} className="text-xs font-semibold">{allSelected ? "Clear all" : "Select all"}</button>
              </div>

              <div className="mt-4 grid gap-2">
                {brandAccounts.length ? brandAccounts.map((account) => (
                  <label key={account.id} className="flex cursor-pointer items-center gap-3 rounded-xl border p-3 hover:bg-zinc-50">
                    <input type="checkbox" checked={selectedAccounts.includes(account.id)} onChange={() => toggleAccount(account.id)} />
                    <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-zinc-100 text-xs font-bold">{platformLabel[account.platform]?.slice(0, 2) || "SM"}</span>
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold">{platformLabel[account.platform] || account.platform}</span>
                      <span className="block truncate text-xs text-zinc-500">{account.account_name || account.username || "Connected account"}</span>
                    </span>
                  </label>
                )) : (
                  <div className="rounded-xl border border-dashed p-4 text-sm text-zinc-500">
                    No social accounts connected yet.
                    <Link href="/dashboard/social-accounts" className="mt-2 block font-semibold text-zinc-900">Connect accounts →</Link>
                  </div>
                )}
              </div>

              <div className="rounded-xl border bg-zinc-50 p-4">\n                <p className="text-xs font-semibold uppercase tracking-wide text-zinc-500">Connected destinations</p>\n                <p className="mt-1 text-xs text-zinc-500">Only currently connected and usable accounts appear here.</p>\n              </div>\n              <button onClick={publishEverywhere} disabled={loading || !selectedAccounts.length} className="mt-5 w-full rounded-xl bg-zinc-900 px-4 py-4 text-sm font-bold text-white disabled:opacity-50">
                {loading ? "Publishing…" : "PUBLISH NOW"}
              </button>
              <div className="mt-3 grid gap-2">
                <label className="text-xs font-semibold uppercase tracking-wide text-zinc-500">Schedule</label>
                <input type="datetime-local" value={scheduleAt} onChange={(e) => setScheduleAt(e.target.value)} className="rounded-lg border px-3 py-2.5 text-sm" />
                <button onClick={async () => { setLoading(true); setStatus("Scheduling…"); try { await scheduleContent(); } catch (error) { setStatus(error instanceof Error ? error.message : "Scheduling failed."); } finally { setLoading(false); } }} disabled={loading || !selectedAccounts.length} className="w-full rounded-xl border px-4 py-3 text-sm font-semibold disabled:opacity-50">
                  SCHEDULE POST
                </button>
              </div>
              <button onClick={saveDraft} disabled={loading} className="mt-2 w-full rounded-xl border px-4 py-3 text-sm font-semibold">{draftId ? "Save draft now" : "Save draft"}</button>
            </section>

            {publishingResults && (
              <section className="rounded-2xl border bg-white p-5 shadow-sm">
                <h2 className="font-semibold">Publishing results</h2>
                <div className="mt-3 grid gap-2">
                  {publishingResults.map((item, index) => (
                    <div key={index} className="rounded-lg border p-3">
                      <div className="flex justify-between gap-3 text-sm">
                        <span className="font-semibold">{platformLabel[item.platform] || item.platform}</span>
                        <span className={item.status === "published" ? "font-semibold text-emerald-700" : "font-semibold text-red-700"}>{item.status === "published" ? "✓ Published" : "✕ Failed"}</span>
                      </div>
                      <p className="mt-1 text-xs text-zinc-500">{item.accountName}</p>
                      {item.error && <p className="mt-2 text-xs text-red-600">{item.error}</p>}
                    </div>
                  ))}
                </div>
              </section>
            )}

            {status && <div className="rounded-xl border bg-white p-4 text-sm text-zinc-700">{status}</div>}
          </aside>
        </div>
      </div>
    </main>
  );
}
