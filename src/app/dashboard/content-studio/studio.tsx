"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";

type Brand = { id: string; name: string; websiteUrl: string | null };
type Account = { id: string; brand_id: string; platform: string; account_name: string | null; username: string | null; status: string };
type Generated = { title: string; caption: string; hashtags: string[]; rationale: string };
type Media = { url: string; previewUrl?: string; name: string; size: number; status: "uploading" | "uploaded" | "failed"; error?: string };

const platforms = ["tiktok", "instagram", "facebook", "linkedin", "x", "pinterest", "bluesky"] as const;

const networkOptions = [
  { id: "tiktok", label: "TikTok" },
  { id: "instagram", label: "Instagram" },
  { id: "facebook", label: "Facebook" },
  { id: "linkedin", label: "LinkedIn" },
  { id: "x", label: "X" },
  { id: "pinterest", label: "Pinterest" },
  { id: "bluesky", label: "Bluesky" },
  { id: "threads", label: "Threads" },
  { id: "youtube", label: "YouTube" },
  { id: "reddit", label: "Reddit" },
  { id: "snapchat", label: "Snapchat" },
] as const;

const platformLabel: Record<string, string> = {
  tiktok: "TikTok",
  facebook: "Facebook",
  instagram: "Instagram",
  linkedin: "LinkedIn",
  x: "X",
  pinterest: "Pinterest",
  bluesky: "Bluesky",
  threads: "Threads",
  youtube: "YouTube",
  reddit: "Reddit",
  snapchat: "Snapchat",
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
  const [previewPlatform, setPreviewPlatform] = useState("instagram");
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
        setMedia(Array.isArray(item.media_urls) ? item.media_urls.map((url: string) => ({ url: /^https?:\/\//i.test(url) ? url : "", previewUrl: url, name: "Saved media", size: 0, status: /^https?:\/\//i.test(url) ? "uploaded" as const : "failed" as const, error: /^https?:\/\//i.test(url) ? undefined : "This draft contains a temporary browser media URL. Re-upload the image before publishing." })) : []);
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
    const uploadedMedia = media.filter((item) => item.status === "uploaded" && /^https?:\/\//i.test(item.url));
    const hasContent = Boolean(title.trim() || caption.trim() || sourceContent.trim() || uploadedMedia.length);
    if (media.some((item) => item.status === "uploading")) return;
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
  const connectedPlatformCounts = useMemo(
    () => brandAccounts.reduce<Record<string, number>>((counts, account) => {
      counts[account.platform] = (counts[account.platform] ?? 0) + 1;
      return counts;
    }, {}),
    [brandAccounts],
  );
  const previewAccount = brandAccounts.find((account) => account.platform === previewPlatform) ?? brandAccounts[0];
  const previewMedia = media.find((item) => item.status === "uploaded" && (item.previewUrl || item.url));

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
    if (!scheduleAt) { setStatus("Choose a date and time."); return; }
    if (media.some((item) => item.status !== "uploaded" || !/^https?:\/\//i.test(item.url))) { setStatus("All media must finish uploading before scheduling."); return; }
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
    <main className="min-h-[calc(100vh-4.25rem)] bg-[radial-gradient(circle_at_82%_0%,rgba(124,58,237,.08),transparent_30rem)] px-4 py-6 text-white sm:px-6 lg:px-8 lg:py-8">
      <div className="mx-auto max-w-[1480px]">
        <div className="flex flex-col gap-5 border-b border-white/[0.07] pb-6 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <Link href="/dashboard" className="text-xs font-semibold text-white/35 transition hover:text-white">← Home</Link>
            <div className="mt-3 flex items-center gap-3">
              <h1 className="text-3xl font-semibold tracking-[-0.04em] sm:text-4xl">Create content</h1>
              <span className="rounded-full border border-white/[0.08] bg-white/[0.035] px-2.5 py-1 text-[10px] font-semibold text-white/40">
                {autoSaveState === "saving" ? "Saving…" : autoSaveState === "saved" ? "Saved" : autoSaveState === "error" ? "Save error" : "Draft"}
              </span>
            </div>
            <p className="mt-2 max-w-2xl text-sm text-white/40">Create manually, ask BrandMind for help, then choose where and when to publish.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <select value={brandId} onChange={(e) => { setBrandId(e.target.value); setSelectedAccounts([]); }} className="rounded-xl border border-white/[0.09] bg-white/[0.035] px-3.5 py-2.5 text-sm font-semibold text-white outline-none focus-visible:ring-2 focus-visible:ring-violet-300/70">
              {brands.map((brand) => <option key={brand.id} value={brand.id} className="bg-[#11131a]">{brand.name}</option>)}
            </select>
            <Link href="/dashboard/content" className="rounded-xl border border-white/[0.09] bg-white/[0.035] px-4 py-2.5 text-sm font-semibold text-white/65 transition hover:bg-white/[0.07]">Library</Link>
          </div>
        </div>

        <div className="mt-6 grid gap-5 xl:grid-cols-[minmax(0,1fr)_390px]">
          <section className="space-y-5">
            <div className="rounded-[20px] border border-white/[0.08] bg-white/[0.025] p-4 shadow-[0_18px_55px_rgba(0,0,0,.16)] sm:p-5">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-violet-200/55">Content</p>
                  <h2 className="mt-2 text-xl font-semibold">What do you want to publish?</h2>
                </div>
                <span className="text-[11px] text-white/25">Manual control</span>
              </div>

              <div className="mt-6 grid gap-4">
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Internal title"
                  className="rounded-2xl border border-white/[0.08] bg-black/10 px-4 py-3.5 text-sm font-medium text-white outline-none placeholder:text-white/20 focus:border-violet-300/40 focus:ring-2 focus:ring-violet-300/10"
                />
                <textarea
                  value={caption}
                  onChange={(e) => setCaption(e.target.value)}
                  placeholder="Write your post…"
                  className="min-h-[190px] resize-y rounded-2xl border border-white/[0.08] bg-black/10 p-5 text-[15px] leading-7 text-white outline-none placeholder:text-white/20 focus:border-violet-300/40 focus:ring-2 focus:ring-violet-300/10"
                />
                <input
                  value={hashtags}
                  onChange={(e) => setHashtags(e.target.value)}
                  placeholder="#hashtags"
                  className="rounded-2xl border border-white/[0.08] bg-black/10 px-4 py-3.5 text-sm text-white outline-none placeholder:text-white/20 focus:border-violet-300/40"
                />
              </div>

              <div className="mt-4 rounded-xl border border-violet-300/[0.12] bg-gradient-to-br from-violet-400/[0.08] to-cyan-300/[0.025] p-4 sm:p-5">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-violet-300/10 text-violet-200">✦</span>
                      <div>
                        <p className="text-sm font-semibold">Ask BrandMind</p>
                        <p className="text-[11px] text-white/35">Turn your idea or source material into a draft.</p>
                      </div>
                    </div>
                  </div>
                  <select value={aiPlatform} onChange={(e) => setAiPlatform(e.target.value as typeof aiPlatform)} className="rounded-xl border border-white/[0.09] bg-black/20 px-3 py-2 text-xs font-semibold text-white/70 outline-none">
                    {platforms.map((platform) => <option key={platform} value={platform} className="bg-[#11131a]">{platformLabel[platform] || platform}</option>)}
                  </select>
                </div>
                <textarea value={sourceContent} onChange={(e) => setSourceContent(e.target.value)} placeholder="Give BrandMind the facts, idea, talking points or source material…" className="mt-4 min-h-28 w-full resize-y rounded-xl border border-white/[0.07] bg-black/15 p-3.5 text-sm leading-6 text-white outline-none placeholder:text-white/20 focus:border-violet-300/35" />
                <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_180px]">
                  <input value={sourceUrl} onChange={(e) => setSourceUrl(e.target.value)} placeholder="Source URL (optional)" className="rounded-xl border border-white/[0.07] bg-black/15 px-3 py-2.5 text-xs text-white outline-none placeholder:text-white/20" />
                  <input value={objective} onChange={(e) => setObjective(e.target.value)} placeholder="Objective" className="rounded-xl border border-white/[0.07] bg-black/15 px-3 py-2.5 text-xs text-white outline-none placeholder:text-white/20" />
                </div>
                <div className="mt-3 flex justify-end">
                  <button onClick={generate} disabled={loading || !sourceContent.trim()} className="rounded-xl bg-white px-4 py-2.5 text-xs font-bold text-zinc-950 transition hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-40">
                    {loading ? "Working…" : "Generate suggestion"}
                  </button>
                </div>
              </div>
            </div>

            <div className="rounded-[20px] border border-white/[0.08] bg-white/[0.025] p-4 shadow-[0_18px_55px_rgba(0,0,0,.14)] sm:p-5">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/30">Media</p>
                  <h2 className="mt-2 text-xl font-semibold">Add your artwork</h2>
                  <p className="mt-1 text-xs text-white/30">JPG, PNG or WebP · up to 10 MB each</p>
                </div>
                <button type="button" onClick={() => fileInput.current?.click()} disabled={loading} className="rounded-xl border border-white/[0.09] bg-white/[0.035] px-4 py-2.5 text-xs font-bold text-white/70 transition hover:bg-white/[0.07] disabled:opacity-40">+ Add media</button>
                <input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={(e) => uploadFiles(e.target.files)} />
              </div>
              {media.length ? (
                <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                  {media.map((item, index) => (
                    <div key={item.url || item.previewUrl || item.name + index} className="group relative overflow-hidden rounded-2xl border border-white/[0.08] bg-black/20">
                      <img src={item.previewUrl || item.url} alt={item.name} className="aspect-square w-full object-cover" />
                      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent p-3 pt-8">
                        <p className="truncate text-[10px] text-white/65">{item.status === "uploading" ? "Uploading…" : item.status === "failed" ? "Upload failed" : item.name}</p>
                      </div>
                      <button type="button" onClick={() => removeMedia(item.url || item.previewUrl || "")} className="absolute right-2 top-2 rounded-lg bg-black/70 px-2 py-1 text-[10px] font-semibold text-white/80 opacity-0 transition group-hover:opacity-100 focus:opacity-100">Remove</button>
                    </div>
                  ))}
                </div>
              ) : (
                <button type="button" onClick={() => fileInput.current?.click()} className="mt-5 flex min-h-32 w-full flex-col items-center justify-center rounded-2xl border border-dashed border-white/[0.10] bg-black/10 text-center transition hover:border-violet-300/30 hover:bg-violet-300/[0.025]">
                  <span className="text-2xl text-white/25">＋</span>
                  <span className="mt-2 text-sm font-semibold text-white/55">Drop or choose media</span>
                  <span className="mt-1 text-xs text-white/25">Your original artwork is preserved in storage.</span>
                </button>
              )}
            </div>

            <div className="rounded-[20px] border border-white/[0.08] bg-white/[0.025] p-4 sm:p-5">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/30">Optional</p>
                <h2 className="mt-2 text-xl font-semibold">Add a destination link</h2>
              </div>
              <input value={publishedLink} onChange={(e) => setPublishedLink(e.target.value)} placeholder="https://example.com/story" className="mt-5 w-full rounded-2xl border border-white/[0.08] bg-black/10 px-4 py-3.5 text-sm text-white outline-none placeholder:text-white/20 focus:border-violet-300/40" />
              <p className="mt-2 text-xs text-white/25">This link is included in the published post. It is separate from your source material.</p>
            </div>
          </section>

          <aside className="h-fit space-y-4 xl:sticky xl:top-24">
            <section className="rounded-[20px] border border-white/[0.08] bg-white/[0.035] p-4 shadow-[0_18px_55px_rgba(0,0,0,.18)] sm:p-5">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-cyan-200/45">Live preview</p>
                  <h2 className="mt-1.5 text-base font-semibold">How it will look</h2>
                </div>
                <span className="rounded-full border border-white/[0.07] bg-white/[0.035] px-2 py-1 text-[9px] font-semibold text-white/35">
                  {previewAccount ? platformLabel[previewAccount.platform] || previewAccount.platform : "Preview"}
                </span>
              </div>
              <div className="mt-3 flex gap-1 overflow-x-auto pb-1">
                {brandAccounts.map((account) => (
                  <button
                    key={account.id}
                    type="button"
                    onClick={() => setPreviewPlatform(account.platform)}
                    className={`shrink-0 rounded-lg px-2.5 py-1.5 text-[10px] font-semibold transition ${previewPlatform === account.platform ? "bg-white/[0.1] text-white" : "text-white/30 hover:bg-white/[0.05] hover:text-white/65"}`}
                  >
                    {platformLabel[account.platform] || account.platform}
                  </button>
                ))}
              </div>
              <div className="mt-3 overflow-hidden rounded-[16px] border border-black/10 bg-white text-zinc-900 shadow-[0_12px_35px_rgba(0,0,0,.18)]">
                <div className="flex items-center gap-2 border-b border-zinc-100 px-3 py-2.5">
                  <div className="flex h-7 w-7 items-center justify-center rounded-full bg-zinc-900 text-[9px] font-bold text-white">
                    {previewAccount ? (previewAccount.account_name || previewAccount.username || "BM").slice(0, 2).toUpperCase() : "BM"}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-[10px] font-bold">{previewAccount?.account_name || previewAccount?.username || "Your brand"}</p>
                    <p className="text-[9px] text-zinc-400">{platformLabel[previewPlatform] || previewPlatform} · now</p>
                  </div>
                </div>
                {previewMedia ? (
                  <img src={previewMedia.previewUrl || previewMedia.url} alt="Post preview" className="aspect-[4/3] w-full object-cover" />
                ) : (
                  <div className="flex aspect-[4/3] items-center justify-center bg-zinc-100 text-[10px] font-semibold text-zinc-400">Add media to preview the visual</div>
                )}
                <div className="space-y-1.5 px-3 py-3">
                  <p className="line-clamp-5 whitespace-pre-wrap text-[11px] leading-5 text-zinc-700">{caption || "Your caption will appear here as you write."}</p>
                  {hashtags && <p className="line-clamp-2 text-[10px] text-violet-600">{hashtags}</p>}
                </div>
              </div>
            </section>

            <section className="rounded-[20px] border border-white/[0.08] bg-white/[0.035] p-4 shadow-[0_18px_55px_rgba(0,0,0,.18)] sm:p-5">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/30">Destinations</p>
                  <h2 className="mt-2 text-xl font-semibold">Publish to</h2>
                </div>
                <button type="button" onClick={selectAll} disabled={!brandAccounts.length} className="text-[11px] font-semibold text-white/35 transition hover:text-white disabled:opacity-30">{allSelected ? "Clear" : "Select all"}</button>
              </div>
              <div className="mt-5 grid gap-2">
                {brandAccounts.length ? brandAccounts.map((account) => (
                  <label key={account.id} className="group flex cursor-pointer items-center gap-3 rounded-2xl border border-white/[0.07] bg-black/10 p-3 transition hover:border-white/[0.13] hover:bg-white/[0.035]">
                    <input type="checkbox" checked={selectedAccounts.includes(account.id)} onChange={() => toggleAccount(account.id)} className="h-4 w-4 accent-violet-400" />
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/[0.07] text-[10px] font-bold text-white/70">{platformLabel[account.platform]?.slice(0, 2) || "SM"}</span>
                    <span className="min-w-0">
                      <span className="block truncate text-xs font-semibold text-white/80">{platformLabel[account.platform] || account.platform}</span>
                      <span className="block truncate text-[10px] text-white/30">{account.account_name || account.username || "Connected account"}</span>
                    </span>
                  </label>
                )) : (
                  <div className="rounded-2xl border border-dashed border-white/10 p-4">
                    <p className="text-xs leading-5 text-white/35">No connected accounts for this brand.</p>
                    <Link href="/dashboard/social-accounts" className="mt-2 inline-block text-xs font-semibold text-white/70">Connect accounts →</Link>
                  </div>
                )}
              </div>
            </section>

            <section className="rounded-[20px] border border-white/[0.08] bg-white/[0.025] p-4 sm:p-5">
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/30">When</p>
              <div className="mt-4 grid grid-cols-2 gap-2 rounded-xl bg-black/15 p-1">
                <button type="button" className="rounded-lg bg-white/[0.08] px-3 py-2 text-xs font-semibold text-white/75">Now</button>
                <button type="button" onClick={() => document.getElementById("schedule-panel")?.scrollIntoView({ behavior: "smooth", block: "center" })} className="rounded-lg px-3 py-2 text-xs font-semibold text-white/35 transition hover:text-white/70">Schedule</button>
              </div>
              <button onClick={publishEverywhere} disabled={loading || !selectedAccounts.length} className="mt-4 w-full rounded-2xl bg-white px-4 py-3.5 text-sm font-bold text-zinc-950 shadow-[0_10px_35px_rgba(255,255,255,.07)] transition hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-40">
                {loading ? "Publishing…" : "Publish now"}
              </button>
              <button onClick={saveDraft} disabled={loading} className="mt-2 w-full rounded-2xl border border-white/[0.09] bg-white/[0.025] px-4 py-3 text-sm font-semibold text-white/70 transition hover:bg-white/[0.06] disabled:opacity-40">
                {draftId ? "Save draft" : "Save draft"}
              </button>
            </section>

            <section id="schedule-panel" className="rounded-[20px] border border-white/[0.08] bg-white/[0.025] p-4 sm:p-5">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/30">Schedule</p>
                  <h2 className="mt-2 text-lg font-semibold">Choose when</h2>
                </div>
                <span className="text-[10px] text-white/25">Local time</span>
              </div>
              <input type="datetime-local" value={scheduleAt} onChange={(e) => setScheduleAt(e.target.value)} className="mt-4 w-full rounded-xl border border-white/[0.08] bg-black/15 px-3 py-3 text-sm text-white outline-none [color-scheme:dark]" />
              <button onClick={async () => { setLoading(true); setStatus("Scheduling…"); try { await scheduleContent(); } catch (error) { setStatus(error instanceof Error ? error.message : "Scheduling failed."); } finally { setLoading(false); } }} disabled={loading || !selectedAccounts.length} className="mt-3 w-full rounded-xl border border-white/[0.09] bg-white/[0.035] px-4 py-3 text-sm font-semibold text-white/75 transition hover:bg-white/[0.07] disabled:opacity-40">
                Schedule post
              </button>
            </section>

            {publishingResults && (
              <section className="rounded-[26px] border border-white/[0.08] bg-white/[0.025] p-5 sm:p-6">
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/30">Result</p>
                <h2 className="mt-2 text-lg font-semibold">Publishing results</h2>
                <div className="mt-4 grid gap-2">
                  {publishingResults.map((item, index) => (
                    <div key={index} className="rounded-xl border border-white/[0.07] bg-black/10 p-3">
                      <div className="flex justify-between gap-3 text-xs">
                        <span className="font-semibold text-white/75">{platformLabel[item.platform] || item.platform}</span>
                        <span className={item.status === "published" ? "font-semibold text-emerald-300" : "font-semibold text-red-300"}>{item.status === "published" ? "✓ Published" : "✕ Failed"}</span>
                      </div>
                      <p className="mt-1 text-[10px] text-white/30">{item.accountName}</p>
                      {item.error && <p className="mt-2 text-[10px] text-red-300/80">{item.error}</p>}
                    </div>
                  ))}
                </div>
              </section>
            )}

            {status && (
              <div className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-4 text-xs leading-5 text-white/55">
                {status}
              </div>
            )}
          </aside>
        </div>
      </div>
    </main>
  );
}
