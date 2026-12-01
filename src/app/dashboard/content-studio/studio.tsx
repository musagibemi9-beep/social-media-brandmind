"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import AppIcon from "@/components/app-icon";
import SafeImage from "@/components/safe-image";
import {createClient as createBrowserSupabaseClient} from "@/lib/supabase/client";
import CloudFilePicker from "@/components/cloud-file-picker";
import LinkMediaPicker from "@/components/link-media-picker";
import type {LibraryAsset} from "@/lib/media/library-assets";
import {POST_TEMPLATES} from "@/lib/content/create-hub";
import type {DrivePickerConfig} from "@/components/drive-file-picker";
import type {DropboxPickerConfig} from "@/components/dropbox-file-picker";
import type {OneDriveConfig} from "@/components/onedrive-file-picker";
import SocialPlatformIcon from "@/components/social-platform-icon";
import { generateLocalStudioContent } from "./local-content";
import { BLUESKY_MAX_GRAPHEMES, inspectBlueskyText } from "@/lib/social/bluesky-text";
import { buildProviderCapabilityMap, capabilityBadgeText, type ProviderCapability } from "@/lib/social/provider-capabilities";
import { nextLocalDateTimeForUtcSlot, topBestTimeSlots, type BestTimeRow } from "@/lib/growth/growth-validation";

type Brand = { id: string; name: string; websiteUrl: string | null };
type Account = { id: string; brand_id: string; platform: string; account_name: string | null; username: string | null; status: string; provider_account_id: string };
type Media = { url: string; previewUrl?: string; name: string; size: number; kind?: "image" | "video"; status: "uploading" | "uploaded" | "failed"; error?: string };

function isVideoMedia(item: Media) {
  return item.kind === "video" || /\.(?:mp4|webm|mov)(?:[?#]|$)/i.test(item.url || item.previewUrl || "");
}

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

function toLocalDateTimeInput(value: string | Date) {
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

function countGraphemes(value: string) {
  if (typeof Intl !== "undefined" && "Segmenter" in Intl) {
    const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });
    return Array.from(segmenter.segment(value)).length;
  }
  return Array.from(value).length;
}

function truncateGraphemes(value: string, max: number) {
  if (countGraphemes(value) <= max) return value;
  if (typeof Intl !== "undefined" && "Segmenter" in Intl) {
    const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });
    return Array.from(segmenter.segment(value)).slice(0, max).map((part) => part.segment).join("");
  }
  return Array.from(value).slice(0, max).join("");
}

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

export default function ContentStudio({ brands, accounts, initialScheduledAt, onClose, initialBrandId, initialCopy, initialArstarIdeaId, initialProvider, autoOpenDrive=false, canvaAvailable=false, adobeConfig, driveConfig, dropboxConfig, oneDriveConfig, youtubePublishingEnabled = false, bestTimeSlots = [], providerCapabilities }: { brands: Brand[]; accounts: Account[]; initialScheduledAt?: string; onClose?: () => void; initialBrandId?:string; initialCopy?:{title:string;caption:string;sourceUrl?:string}; initialArstarIdeaId?:string; initialProvider?:string; autoOpenDrive?:boolean; canvaAvailable?:boolean; adobeConfig?:import("@/components/adobe-express-picker").AdobeExpressConfig|null; driveConfig?:DrivePickerConfig|null; dropboxConfig?:DropboxPickerConfig|null; oneDriveConfig?:OneDriveConfig|null; youtubePublishingEnabled?: boolean; bestTimeSlots?: BestTimeRow[]; providerCapabilities?: Record<string, ProviderCapability> }) {
  const capMap = useMemo(() => providerCapabilities ?? buildProviderCapabilityMap(), [providerCapabilities]);
  const [brandId, setBrandId] = useState(brands.find(brand=>brand.id===initialBrandId)?.id??brands[0]?.id??"");
  const [flowStep, setFlowStep] = useState<"compose" | "accounts" | "schedule" | "legacy">("compose");
  const [returnTo, setReturnTo] = useState(initialScheduledAt ? "/dashboard/calendar" : "/dashboard");
  const [title, setTitle] = useState("");
  const [caption, setCaption] = useState("");
  const [rationale, setRationale] = useState("");
  const [hashtags, setHashtags] = useState("");
  const [sourceContent, setSourceContent] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const detectedLink=([caption.match(/https:\/\/[^\s<>"']+/i)?.[0],sourceUrl].filter(Boolean) as string[]).map(raw=>raw.replace(/[.,;!?\])}]+$/,"")).find(raw=>{try{const url=new URL(raw);return url.protocol==="https:"&&!url.username&&!url.password&&!url.port&&url.hostname.includes(".");}catch{return false;}})??"";
  const [publishedLink, setPublishedLink] = useState("");
  const [scheduleAt, setScheduleAt] = useState(initialScheduledAt ?? "");
  const [minScheduleDateTime, setMinScheduleDateTime] = useState("");
  const [savedScheduleAt, setSavedScheduleAt] = useState("");
  const [isScheduled, setIsScheduled] = useState(false);
  const [evergreenEnabled, setEvergreenEnabled] = useState(false);
  const [evergreenRepeatDays, setEvergreenRepeatDays] = useState(21);
  const [evergreenRemainingCycles, setEvergreenRemainingCycles] = useState(0);
  const [nextQueuePreview, setNextQueuePreview] = useState<string | null>(null);
  const [objective, setObjective] = useState("Educate and build trust");
  const [sidePanel,setSidePanel]=useState<"preview"|"ai"|"templates">("preview");
  const [templateQuery,setTemplateQuery]=useState("");
  const [rewriteIntent,setRewriteIntent]=useState("");
  const [aiPlatform, setAiPlatform] = useState<(typeof platforms)[number]>("linkedin");
  const [aiTask, setAiTask] = useState<"ideas" | "draft" | "rewrite" | "campaign">("draft");
  const [aiIdeas, setAiIdeas] = useState<string[]>([]);
  const [previewPlatform, setPreviewPlatform] = useState("instagram");
  const [media, setMedia] = useState<Media[]>([]);
  const [selectedAccounts, setSelectedAccounts] = useState<string[]>([]);
  const [status, setStatus] = useState(initialScheduledAt ? `Ready to create a post for ${new Date(initialScheduledAt).toLocaleString()}.` : "");
  const [publishingResults, setPublishingResults] = useState<Array<{ platform: string; accountName: string; status: string; error?: string }> | null>(null);
  const [loading, setLoading] = useState(false);
  const localGeneration = useRef<AbortController|null>(null);
  const [localGenerating, setLocalGenerating] = useState(false);
  const [writer,setWriter]=useState<"cloud"|"local">("cloud");
  useEffect(()=>()=>localGeneration.current?.abort(),[]);
  const [draftId, setDraftId] = useState<string | null>(null);
  // Keep one stable idempotency key through network retries of this Publish Now action.
  const publishRequestKey = useRef<string | null>(null);
  const [autoSaveState, setAutoSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [draftFeedback, setDraftFeedback] = useState<"positive" | "negative" | null>(null);
  const [feedbackStatus, setFeedbackStatus] = useState("");
  const hydrated = useRef(false);
  const [historicalPost,setHistoricalPost]=useState<string|null>(null);
  const publicationSubmitted=useRef(false);
  const [submittedForPublish,setSubmittedForPublish]=useState(false);
  const savedSnapshot=useRef<string|null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const temporaryMediaUrls = useRef<string[]>([]);

  useEffect(() => {
    const updateMin = () => setMinScheduleDateTime(new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16));
    queueMicrotask(updateMin);
    const interval = window.setInterval(updateMin, 60_000);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    const urls = temporaryMediaUrls.current;
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams(window.location.search);
    const contentId = params.get("contentId");
    const duplicateFrom = contentId ? null : params.get("duplicateFrom");
    const sourceId = contentId || duplicateFrom;
    const duplicating = Boolean(duplicateFrom);
    const brandFromLink = params.get("brandId");
    const requestedScheduleAt = params.get("scheduledAt");
    const requestedReturnTo = params.get("returnTo");
    const prefill = params.get("prefill");
    const validLinkedBrand = !brandFromLink || brands.some(brand=>brand.id===brandFromLink);
    const sourceTitleParam = params.get("sourceTitle");
    const sourceTextParam = params.get("sourceText");
    const sourceUrlParam = params.get("sourceUrl");
    queueMicrotask(() => {
      if (!active) return;
      if (!contentId && brandFromLink && brands.some((brand) => brand.id === brandFromLink)) {
        setBrandId(brandFromLink);
        setSelectedAccounts([]);
      }
      if (requestedReturnTo?.startsWith("/dashboard") && !requestedReturnTo.startsWith("//")) setReturnTo(requestedReturnTo);
      if(!sourceId && !validLinkedBrand){setBrandId("");setStatus("Select an available brand before creating content.");hydrated.current=true;return;}
      if (requestedScheduleAt && !contentId) {
        setScheduleAt(requestedScheduleAt);
        setFlowStep("schedule");
        setStatus(`Ready to create a post for ${new Date(requestedScheduleAt).toLocaleString()}.`);
      }
      if (!sourceId && (prefill === "post" || prefill === "template") && sourceUrlParam && validLinkedBrand) {
        setSourceUrl(sourceUrlParam);
        setSourceContent(sourceTextParam ?? "");
        setTitle(sourceTitleParam ?? "Website post");
        if (prefill === "post") {
          setCaption([sourceTitleParam, sourceTextParam?.slice(0, 520), `Read more: ${sourceUrlParam}`].filter(Boolean).join("\n\n"));
          setStatus("Website content copied into a new draft. Edit it before publishing.");
        } else if (prefill === "template") {
          setCaption(`What we want you to know about ${sourceTitleParam ?? "this topic"}:\n\n[Share the key insight]\n\n[Explain why it matters to your audience]\n\nRead more: ${sourceUrlParam}`);
          setStatus("Template loaded. Replace the prompts with your brand's message.");
        }
      }
      if (!sourceId&&initialCopy&&validLinkedBrand){setTitle(initialCopy.title);setCaption(initialCopy.caption);setSourceUrl(initialCopy.sourceUrl??"");setStatus("Source copied into a new draft. Review and edit before publishing.");}
      if (!sourceId) {
        hydrated.current = true;
      }
    });
    if (!sourceId) {
      return () => { active = false; };
    }
    (async () => {
      try {
        const response = await fetch(`/api/content?contentId=${encodeURIComponent(sourceId)}`, { cache: "no-store" });
        const data = await response.json();
        if (!active) return;
        if (!response.ok || !data.item) throw new Error(data.error || "Post not found.");
        const item = data.item;
        if (!brands.some((brand) => brand.id === item.brand_id)) {
          throw new Error("This post is unavailable in the active workspace.");
        }
        if(!duplicating){
          const targetResponse=await fetch(`/api/content-targets?contentId=${encodeURIComponent(item.id)}`,{cache:"no-store"});
          const targetData=await targetResponse.json();
          if (!active) return;
          if(!targetResponse.ok||!Array.isArray(targetData.targets))throw new Error("Could not verify publishing history. Open the Library and try again.");
          const hasHistory=targetData.targets.some((target:{status?:string;provider_post_id?:string|null;published_at?:string|null})=>target.status!=="queued"||Boolean(target.provider_post_id)||Boolean(target.published_at));
          if(hasHistory||["published","partial","publishing","failed","needs_review"].includes(item.status)){
            setHistoricalPost(item.id);return;
          }
        }
        // Reuse starts a brand-scoped draft. No existing post ID, targets or schedule.
        setDraftId(duplicating ? null : item.id);
        setBrandId(item.brand_id);
        setSelectedAccounts([]);
        setFlowStep("compose");
        setTitle(duplicating ? `${item.title || "Untitled post"} (copy)` : item.title ?? "");
        setCaption(item.caption ?? "");
        setRationale(item.ai_rationale ?? "");
        setHashtags(Array.isArray(item.hashtags) ? item.hashtags.join(" ") : "");
        setSourceContent(item.source_content ?? "");
        setSourceUrl(item.source_url ?? "");
        const loadedScheduleAt = !duplicating && item.scheduled_at ? toLocalDateTimeInput(item.scheduled_at) : "";
        setScheduleAt(loadedScheduleAt);
        setSavedScheduleAt(loadedScheduleAt);
        setIsScheduled(!duplicating && item.status === "scheduled" && Boolean(loadedScheduleAt));
        setEvergreenEnabled(Boolean(item.evergreen_enabled));
        setEvergreenRemainingCycles(typeof item.evergreen_remaining_cycles === "number" ? item.evergreen_remaining_cycles : 0);
        if (typeof item.evergreen_repeat_days === "number" && item.evergreen_repeat_days >= 7) {
          setEvergreenRepeatDays(item.evergreen_repeat_days);
        }
        setObjective(item.objective ?? "Educate and build trust");
        setMedia(Array.isArray(item.media_urls) ? item.media_urls.filter((url: unknown): url is string => typeof url === "string").map((url: string) => ({
          url: /^https?:\/\//i.test(url) ? url : "",
          previewUrl: url,
          name: "Saved media",
          size: 0,
          status: /^https?:\/\//i.test(url) ? "uploaded" as const : "failed" as const,
          error: /^https?:\/\//i.test(url) ? undefined : "The source media needs re-uploading.",
          kind: /\.(?:mp4|mov|webm)(?:[?#]|$)/i.test(url) ? "video" as const : "image" as const,
        })) : []);
        setStatus(duplicating ? "Reusable draft loaded under the original brand. Review media and choose destinations."
          : new URLSearchParams(window.location.search).get("action") === "publish"
            ? "Post loaded. Review and select the exact destinations before publishing." : "Post loaded.");
      } catch (error) {
        setBrandId("");
        setStatus(error instanceof Error ? error.message : "Could not load post.");
      } finally {
        hydrated.current = true;
      }
    })();
  }, []);

  useEffect(() => {
    if (!hydrated.current || !brandId || historicalPost || publicationSubmitted.current) return;
    const uploadedMedia = media.filter((item) => item.status === "uploaded" && /^https?:\/\//i.test(item.url));
    const hasContent = Boolean(title.trim() || caption.trim() || sourceContent.trim() || uploadedMedia.length);
    if (media.some((item) => item.status === "uploading")) return;
    if (!hasContent || loading) return;
    const snapshot=JSON.stringify([brandId,title,caption,hashtags,sourceContent,sourceUrl,rationale,objective,uploadedMedia.map(item=>item.url),isScheduled,savedScheduleAt,evergreenEnabled,evergreenRepeatDays]);
    if(savedSnapshot.current===snapshot)return;
    const timer = window.setTimeout(async () => {
      setAutoSaveState("saving");
      try {
        const payload = {
          contentId: draftId,
          brandId,
          title: title.trim() || "Untitled post",
          caption,
          rationale: rationale || null,
          hashtags: hashtags.split(/[\s,]+/).filter(Boolean),
          platform: "multi-platform",
          format: "social-post",
          objective,
          sourceContent: sourceContent || null,
          sourceUrl: sourceUrl || null,
          mediaUrls: uploadedMedia.map((item) => item.url),
          status: isScheduled ? "scheduled" : "draft",
          scheduledAt: isScheduled && savedScheduleAt ? new Date(savedScheduleAt).toISOString() : null,
          evergreenEnabled,
          evergreenRepeatDays,
          ...(!draftId && initialArstarIdeaId ? { arstarIdeaId: initialArstarIdeaId } : {}),
        };
        const response = await fetch("/api/content", {
          method: draftId ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(draftId ? payload : { ...payload, contentId: undefined }),
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Auto-save failed.");
        savedSnapshot.current=snapshot;
        setDraftId(data.item.id);
        setAutoSaveState("saved");
      } catch {
        setAutoSaveState("error");
      }
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [brandId, title, caption, hashtags, sourceContent, sourceUrl, rationale, objective, media, draftId, loading, isScheduled, savedScheduleAt, historicalPost, evergreenEnabled, evergreenRepeatDays, initialArstarIdeaId]);

  useEffect(() => {
    let active = true;
    if (!brandId) {
      queueMicrotask(() => { if (active) setNextQueuePreview(null); });
      return () => { active = false; };
    }
    fetch(`/api/publishing/queue-settings?brandId=${encodeURIComponent(brandId)}`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && Array.isArray(data?.nextSlots) && typeof data.nextSlots[0] === "string") {
          setNextQueuePreview(data.nextSlots[0]);
        }
      })
      .catch(() => undefined);
    return () => { active = false; };
  }, [brandId]);

  const brandAccounts = useMemo(
    () => accounts.filter((a) => a.brand_id === brandId),
    [accounts, brandId],
  );

  const availableAccounts = useMemo(() => brandAccounts.filter((account) =>
    account.status === "connected" && (account.platform !== "youtube" || youtubePublishingEnabled)
  ), [brandAccounts, youtubePublishingEnabled]);
  const unavailableAccounts = brandAccounts.length - availableAccounts.length;
  const allSelected = availableAccounts.length > 0 && availableAccounts.every((account) => selectedAccounts.includes(account.id));
  const connectedPlatformCounts = useMemo(
    () => brandAccounts.reduce<Record<string, number>>((counts, account) => {
      counts[account.platform] = (counts[account.platform] ?? 0) + 1;
      return counts;
    }, {}),
    [brandAccounts],
  );
  const previewAccount = brandAccounts.find((account) => account.platform === previewPlatform && selectedAccounts.includes(account.id)) ?? brandAccounts.find((account) => account.platform === previewPlatform);
  const previewMedia = media.find((item) => item.previewUrl || item.url);
  const previewRatio: Record<string, { ratio: string; label: string }> = {
    instagram: { ratio: "4 / 5", label: "Portrait · 4:5" },
    tiktok: { ratio: "9 / 16", label: "Vertical · 9:16" },
    facebook: { ratio: "4 / 5", label: "Portrait · 4:5" },
    linkedin: { ratio: "1.91 / 1", label: "Landscape · 1.91:1" },
    x: { ratio: "16 / 9", label: "Landscape · 16:9" },
    pinterest: { ratio: "2 / 3", label: "Portrait · 2:3" },
    bluesky: { ratio: "4 / 3", label: "Landscape · 4:3" },
    threads: { ratio: "4 / 5", label: "Portrait · 4:5" },
    youtube: { ratio: "9 / 16", label: "Shorts · 9:16" },
  };
  const blueskySelected = selectedAccounts.some(
    (id) => brandAccounts.find((account) => account.id === id)?.platform === "bluesky",
  );
  const outgoingBlueskyCaption = publishedLink && !caption.includes(publishedLink)
    ? `${caption.trim()}\n\n${publishedLink}`
    : caption.trim();
  const blueskyValidation = inspectBlueskyText(outgoingBlueskyCaption);
  const captionGraphemes = blueskySelected ? blueskyValidation.graphemes : countGraphemes(caption);
  const blueskyCaptionTooLong = blueskySelected && !blueskyValidation.valid;

  function toggleAccount(id: string) {
    if (!availableAccounts.some((account) => account.id === id)) return;
    setSelectedAccounts((current) => current.includes(id) ? current.filter((x) => x !== id) : [...current, id]);
  }

  function selectAll() {
    setSelectedAccounts(allSelected ? [] : availableAccounts.map((account) => account.id));
  }

  async function uploadFiles(files: FileList | File[] | null) {
    if (!files?.length || loading) return;
    if(!brandId){setStatus("Select a brand before adding media.");if(fileInput.current)fileInput.current.value="";return;}
    if(!window.confirm("These files will be stored for social publishing and accessible to anyone with their media links. Only add media you are authorized to share publicly. Continue?")){if(fileInput.current)fileInput.current.value="";return;}
    setLoading(true);
    setStatus("Uploading…");
    let errors = 0;
    try {
      for (const file of Array.from(files)) {
        // A local object URL uniquely identifies each upload, even when names repeat.
        const previewUrl = URL.createObjectURL(file);
        temporaryMediaUrls.current.push(previewUrl);
        setMedia((current) => [...current, {
          url: "", previewUrl, name: file.name, size: file.size,
          kind: file.type.startsWith("video/") ? "video" : "image", status: "uploading",
        }]);
        try {
          let data: {url:string};
          if(file.size>3_900_000){
            if(file.size>25_000_000)throw new Error("Choose a file of 25 MB or smaller.");
            const meta={brandId,name:file.name,type:file.type,size:file.size};
            const request=async(action:string,path?:string)=>{
              const response=await fetch("/api/content-media/large",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({...meta,action,path})});
              const result=await response.json().catch(()=>null);
              if(!response.ok||!result)throw new Error(result?.error||"Large media upload failed.");
              return result;
            };
            const prepared=await request("prepare");
            if(typeof prepared.path!=="string"||typeof prepared.token!=="string")throw new Error("Upload authorization was incomplete.");
            let finalizing=false;
            try{
              const storage=createBrowserSupabaseClient().storage.from("arstar-media-staging");
              const {error}=await storage.uploadToSignedUrl(prepared.path,prepared.token,file,{contentType:file.type,upsert:false});
              if(error)throw new Error("Private upload failed: "+error.message);
              finalizing=true;
              data=await request("finish",prepared.path);
              if(typeof data.url!=="string"||!data.url)throw new Error("Validated upload was not confirmed.");
            }catch(error){
              // Do not retry a possibly committed finalize automatically.
              if(!finalizing)await request("discard",prepared.path).catch(()=>undefined);
              throw error;
            }
          }else{
            const form = new FormData();
            form.append("file", file);
            form.append("brandId", brandId);
            const response = await fetch("/api/content-media", { method: "POST", body: form });
            data = await response.json();
            if (!response.ok || !data.url) throw new Error((data as {error?:string}).error || "Media upload failed.");
          }
          setMedia((current) => current.map((item) => item.previewUrl === previewUrl
            ? { ...item, url: data.url, status: "uploaded" as const, error: undefined } : item));
        } catch (error) {
          errors++;
          const message = error instanceof Error ? error.message : "Media upload failed.";
          setMedia((current) => current.map((item) => item.previewUrl === previewUrl
            ? { ...item, status: "failed" as const, error: message } : item));
        }
      }
      setStatus(errors
        ? `${errors} media file${errors === 1 ? "" : "s"} failed to upload. Remove or replace them before publishing.`
        : "All media uploaded. Review the order and preview before publishing.");
    } finally {
      setLoading(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  }

  function attachLibraryAsset(asset:LibraryAsset){
    if(loading||isScheduled||historicalPost||publicationSubmitted.current||!brandId)return;
    setMedia(current=>current.some(m=>m.url===asset.url)?current:[...current,{url:asset.url,name:asset.name,size:0,kind:asset.mime.startsWith("video/")?"video":"image",status:"uploaded"}]);
    setStatus("Library media selected. Review the preview before saving.");
  }

  function removeMedia(url: string) {
    if (url.startsWith("blob:")) URL.revokeObjectURL(url);
    setMedia((current) => current.filter((item) => item.url !== url && item.previewUrl !== url));
  }

  function moveMedia(index: number, direction: -1 | 1) {
    setMedia((current) => {
      const target = index + direction;
      if (target < 0 || target >= current.length) return current;
      const next = [...current];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  }

  async function generate() {
    if (loading || localGeneration.current || publicationSubmitted.current) return;
    if (!sourceContent.trim() && !(aiTask === "rewrite" && caption.trim())) {setStatus("Describe the topic or idea to generate.");return;}
    if (!brandId) {setStatus("Create or select a brand before generating content.");return;}
    if (isScheduled) {setStatus("This post is already scheduled. Create a separate draft for AI revisions so its scheduled content is not changed.");return;}
    if (!window.confirm(writer==="cloud"?"Send this brief and approved brand context to Cloudflare AI for a draft?":"Run browser-local AI? First use downloads model files and can use significant data, memory and CPU.")) return;
    const controller=new AbortController();
    localGeneration.current=controller;
    setLocalGenerating(true);
    setLoading(true);setStatus(writer==="cloud"?"Requesting Cloudflare AI…":"Loading approved brand context for local AI…");setAiIdeas([]);
    try {
      const input={brandId,task:aiTask,prompt:[sourceContent.trim(),aiTask==="rewrite"?rewriteIntent:""].filter(Boolean).join("\n\n"),existingDraft:caption,platform:aiPlatform,objective,sourceUrl};
      const result=writer==="local"?await generateLocalStudioContent(input,message=>{if(!controller.signal.aborted)setStatus(message)},controller.signal):await (async()=>{const response=await fetch("/api/ai/cloudflare",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({...input,kind:"content"}),signal:controller.signal});const data=await response.json();if(!response.ok||!data.generated)throw Error(data.error||"Cloud AI unavailable.");return data.generated as Awaited<ReturnType<typeof generateLocalStudioContent>>})();
      if(controller.signal.aborted)return;
      setAiIdeas(result.ideas.length?result.ideas:result.creativeDirections);
      if(aiTask==="ideas"||aiTask==="campaign"){setStatus("Local AI concepts ready. Select a concept to make a draft.");return;}
      if(!window.confirm("Apply this AI-generated draft to the editor? Review its facts and wording before publishing. Your normal draft autosave remains active.")){setStatus("AI draft not applied. Existing text retained.");return;}
      if(result.title)setTitle(result.title);
      setCaption(result.caption);setRationale(result.rationale||"");setHashtags(result.hashtags.join(" "));
      setDraftFeedback(null);setFeedbackStatus("");
      setStatus("AI draft ready. Review and edit before publishing.");
    } catch(error) {
      setStatus(controller.signal.aborted?"Local generation cancelled.":error instanceof Error?error.message:"Local AI failed.");
    } finally{
      if(localGeneration.current===controller){localGeneration.current=null;setLocalGenerating(false);}
      setLoading(false);
    }
  }

  async function sendDraftFeedback(rating: "positive" | "negative") {
    if (!brandId || !caption.trim()) return;
    setFeedbackStatus("Saving feedback…");
    try {
      const response = await fetch("/api/ai/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          brandId,
          contentItemId: draftId,
          eventType: "feedback",
          feedbackText: rating === "positive"
            ? "The generated draft was useful and aligned with the request."
            : "The generated draft needs improvement; use this as a negative quality signal.",
          metadata: {
            platform: aiPlatform,
            objective,
            format: "social-post",
            feedbackCategory: rating,
            rating: rating === "positive" ? 5 : 2,
          },
        }),
      });
      const data = await response.json() as { error?: string };
      if (!response.ok) throw new Error(data.error || "Could not save draft feedback.");
      setDraftFeedback(rating);
      setFeedbackStatus("Feedback saved for future Brand Brain context.");
    } catch (error) {
      setFeedbackStatus(error instanceof Error ? error.message : "Could not save draft feedback.");
    }
  }

  async function publishEverywhere() {
    if(loading||publicationSubmitted.current){setStatus("Check Publishing before submitting again.");return;}
    if (blueskyCaptionTooLong) {
      setStatus(blueskyValidation.error ?? "Shorten the Bluesky post before publishing.");
      return;
    }
    if (!brandId || !caption.trim()) {
      setStatus("Write something for your post first.");
      return;
    }
    const postTitle = title.trim() || caption.trim().slice(0, 80) || "Social post";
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

    const destinations = selectedAccounts.map((id) => brandAccounts.find((a) => a.id === id)).filter((a): a is Account => Boolean(a));
    if (destinations.length !== selectedAccounts.length || destinations.some((account) => account.status !== "connected" || (account.platform === "youtube" && !youtubePublishingEnabled))) {
      setStatus("A destination is disconnected or unavailable. Reconnect it in Accounts before publishing.");
      return;
    }
    const confirmed = window.confirm(
      "Publish to these exact external accounts?\n\n" +
      destinations.map((account) => account.platform.toUpperCase() +
        " — " + (account.account_name || account.username || "Account") +
        " (provider ID: " + account.provider_account_id + ")").join("\n") +
      "\n\nSaved labels can differ from live provider identities. In Accounts, choose Check actual profile before confirming. Continue?"
    );
    if (!confirmed) return;

    setLoading(true);
    setPublishingResults(null);
    // Do not let draft autosave rewrite the record after a possibly delivered request.
    publicationSubmitted.current=true;
    setSubmittedForPublish(true);
    setStatus("Submitting to selected provider accounts…");
    if (!publishRequestKey.current) publishRequestKey.current = crypto.randomUUID();
    try {
      const response = await fetch("/api/publishing/publish-now", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contentId: draftId,
          idempotencyKey: publishRequestKey.current,
          brandId,
          title: postTitle,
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
      if (!response.ok && !data.results) {
        if (data.contentId) setDraftId(data.contentId);
        throw new Error(data.error || "Publishing failed. Check publishing history before resubmitting.");
      }
      setPublishingResults(data.results ?? []);
      setDraftId(data.contentId ?? draftId);
      setAutoSaveState("saved");
      const uncertainty = data.uncertain ? ` · ${data.uncertain} needs verification (do not retry blindly)` : "";
      setStatus(`${data.published ?? 0} accepted by providers (visibility not yet verified) · ${data.failed ?? 0} failed${uncertainty}`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Publishing failed.");
    } finally {
      setLoading(false);
    }
  }

  async function scheduleContent() {
    if(publicationSubmitted.current){setStatus("Check Publishing before scheduling this submitted post.");return;}
    if (blueskyCaptionTooLong) {
      setStatus(blueskyValidation.error ?? "Shorten the Bluesky post before scheduling.");
      return;
    }
    if (!brandId || !caption.trim()) { setStatus("Write something for your post first."); return; }
    const postTitle = title.trim() || caption.trim().slice(0, 80) || "Social post";
    if (!selectedAccounts.length) { setStatus("Select at least one destination."); return; }
    if (!scheduleAt) { setStatus("Choose a date and time."); return; }
    const scheduledDate = new Date(scheduleAt);
    if (Number.isNaN(scheduledDate.getTime()) || scheduledDate.getTime() <= Date.now()) {
      setStatus("Choose a future date and time. Scheduled posts cannot be queued in the past.");
      return;
    }
    if (media.some((item) => item.status !== "uploaded" || !/^https?:\/\//i.test(item.url))) { setStatus("All media must finish uploading before scheduling."); return; }
    const destinations = selectedAccounts.map((id) => brandAccounts.find((a) => a.id === id)).filter((a): a is Account => Boolean(a));
    if (destinations.length !== selectedAccounts.length || destinations.some((account) => account.status !== "connected" || (account.platform === "youtube" && !youtubePublishingEnabled))) {
      setStatus("A destination is disconnected or unavailable. Reconnect it in Accounts before scheduling.");
      return;
    }
    const confirmed = window.confirm(
      "Schedule to exactly these accounts?\n\n" +
      destinations.map((account) => account.platform.toUpperCase() + " — " +
        (account.account_name || account.username || "Account") +
        " (provider ID: " + account.provider_account_id + ")").join("\n") +
      "\n\nConfirm these destinations match the actual social Pages or profiles. Check their identities in Accounts if unsure."
    );
    if (!confirmed) return;
    const scheduledAtIso = scheduledDate.toISOString();
    const payload = { contentId: draftId, brandId, title: postTitle, caption, hashtags: hashtags.split(/[\s,]+/).filter(Boolean), platform: "multi-platform", format: "social-post", objective, sourceContent: sourceContent || null, sourceUrl: sourceUrl || null, rationale: rationale || null, mediaUrls: media.filter((item) => item.status === "uploaded").map((item) => item.url), status: "scheduled", scheduledAt: scheduledAtIso, evergreenEnabled, evergreenRepeatDays, ...(!draftId && initialArstarIdeaId ? { arstarIdeaId: initialArstarIdeaId } : {}) };
    const contentResponse = await fetch("/api/content", { method: draftId ? "PUT" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(draftId ? payload : { ...payload, contentId: undefined }) });
    const contentData = await contentResponse.json();
    if (!contentResponse.ok) throw new Error(contentData.error || "Could not save scheduled content.");
    const targetResponse = await fetch("/api/content-targets", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ contentId: contentData.item.id, socialAccountIds: selectedAccounts, scheduledAt: scheduledAtIso }) });
    const targetData = await targetResponse.json();
    if (!targetResponse.ok) throw new Error(targetData.error || "Could not schedule content.");
    setDraftId(contentData.item.id);
    setIsScheduled(true);
    setSavedScheduleAt(scheduleAt);
    setAutoSaveState("saved");
    setStatus(`Scheduled for ${new Date(scheduleAt).toLocaleString()}. This post will publish automatically when the scheduler runs.`);
  }
  async function queueNextSlot() {
    if (loading || publicationSubmitted.current) { setStatus("Check Publishing before queuing again."); return; }
    if (blueskyCaptionTooLong) { setStatus(blueskyValidation.error ?? "Shorten the Bluesky post before queuing."); return; }
    if (!brandId || !caption.trim()) { setStatus("Write something for your post first."); return; }
    if (media.some((item) => item.status === "uploading")) { setStatus("Wait for media upload to finish."); return; }
    if (media.some((item) => item.status === "failed" || (item.url && !/^https?:\/\//i.test(item.url)))) {
      setStatus("One or more media files failed. Re-upload or remove them before queuing.");
      return;
    }
    if (!selectedAccounts.length) {
      setFlowStep("accounts");
      setStatus("Select at least one social account destination before adding to the queue.");
      return;
    }
    const targetAccountIds = selectedAccounts;
    const destinations = targetAccountIds.map((id) => brandAccounts.find((a) => a.id === id)).filter((a): a is Account => Boolean(a));
    const slotText = nextQueuePreview ? new Date(nextQueuePreview).toLocaleString() : "the next open brand queue slot";
    const confirmed = window.confirm(
      `Queue for ${slotText}${evergreenEnabled ? ` (Evergreen auto-repeat every ${evergreenRepeatDays}d)` : ""}?\n\nDestinations:\n` +
      destinations.map((account) => `${account.platform.toUpperCase()} — ${account.account_name || account.username || "Account"}`).join("\n")
    );
    if (!confirmed) return;

    setLoading(true);
    setStatus("Assigning next queue slot…");
    try {
      const postTitle = title.trim() || caption.trim().slice(0, 80) || "Social post";
      const uploadedUrls = media.filter((item) => item.status === "uploaded" && /^https?:\/\//i.test(item.url)).map((item) => item.url);
      const parsedHashtags = hashtags.split(/[\s,]+/).filter(Boolean);
      let queueRequestBody: Record<string, unknown>;

      if (draftId) {
        const saveResp = await fetch("/api/content", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contentId: draftId,
            brandId,
            title: postTitle,
            caption,
            hashtags: parsedHashtags,
            platform: "multi-platform",
            format: "social-post",
            objective,
            sourceContent: sourceContent || null,
            sourceUrl: sourceUrl || null,
            rationale: rationale || null,
            mediaUrls: uploadedUrls,
            status: "draft",
          }),
        });
        const saveJson = await saveResp.json();
        if (!saveResp.ok || !saveJson.item?.id) throw new Error(saveJson.error || "Could not save draft before queuing.");
        queueRequestBody = {
          contentId: draftId,
          brandId,
          socialAccountIds: targetAccountIds,
          evergreenEnabled,
          evergreenRepeatDays,
          evergreenCycles: 3,
        };
      } else {
        queueRequestBody = {
          newContent: {
            brandId,
            title: postTitle,
            caption,
            hashtags: parsedHashtags,
            platform: "multi-platform",
            format: "social-post",
            objective,
            sourceContent: sourceContent || null,
            sourceUrl: sourceUrl || null,
            rationale: rationale || null,
            mediaUrls: uploadedUrls,
            ...(initialArstarIdeaId ? { arstarIdeaId: initialArstarIdeaId } : {}),
          },
          socialAccountIds: targetAccountIds,
          evergreenEnabled,
          evergreenRepeatDays,
          evergreenCycles: 3,
        };
      }

      const queueResp = await fetch("/api/publishing/queue-next", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(queueRequestBody),
      });
      const queueJson = await queueResp.json();
      if (!queueResp.ok || !queueJson.scheduledAt) throw new Error(queueJson.error || "Could not queue post.");

      if (typeof queueJson.contentId === "string") setDraftId(queueJson.contentId);
      const localAt = toLocalDateTimeInput(queueJson.scheduledAt);
      setSelectedAccounts(targetAccountIds);
      setScheduleAt(localAt);
      setSavedScheduleAt(localAt);
      setIsScheduled(true);
      if (evergreenEnabled) setEvergreenRemainingCycles(typeof queueJson.evergreen_remaining_cycles === "number" ? queueJson.evergreen_remaining_cycles : 3);
      setAutoSaveState("saved");
      if (queueJson.nextAvailableAfter) setNextQueuePreview(queueJson.nextAvailableAfter);
      setStatus(
        `Queued for ${new Date(queueJson.scheduledAt).toLocaleString()}` +
        (evergreenEnabled ? ` · Evergreen repeats every ${evergreenRepeatDays}d` : "") +
        ".",
      );
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Could not queue post.");
    } finally {
      setLoading(false);
    }
  }

  async function pauseEvergreenAutomation() {
    if (!draftId || loading) return;
    setLoading(true);
    setStatus("Stopping Evergreen automation…");
    try {
      const resp = await fetch("/api/publishing/evergreen", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contentId: draftId, cancelQueuedTargets: false }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || "Could not pause Evergreen automation.");
      setEvergreenEnabled(false);
      setEvergreenRemainingCycles(0);
      setStatus("Evergreen auto-repeat paused for this post.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Could not pause Evergreen automation.");
    } finally {
      setLoading(false);
    }
  }

  async function saveDraft() {
    if(publicationSubmitted.current){setStatus("Check Publishing before editing this submitted post.");return;}
    if (isScheduled) {
      setStatus("This post is already scheduled. Use Schedule for later to update its publishing time.");
      return;
    }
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
        rationale: rationale || null,
        hashtags: hashtags.split(/[\s,]+/).filter(Boolean),
        platform: "multi-platform",
        format: "social-post",
        objective,
        sourceContent: sourceContent || null,
        sourceUrl: sourceUrl || null,
        mediaUrls: media.filter((item) => item.status === "uploaded").map((item) => item.url),
        status: "draft",
        evergreenEnabled,
        evergreenRepeatDays,
        ...(!draftId && initialArstarIdeaId ? { arstarIdeaId: initialArstarIdeaId } : {}),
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

  function applyTemplate(t:typeof POST_TEMPLATES[number]){
    if(loading||isScheduled||publicationSubmitted.current)return;
    if((caption.trim()||title.trim())&&!window.confirm("Replace the current draft title and caption with this template? Media and selected accounts stay unchanged."))return;
    setTitle(t.name);setCaption(t.body);setRationale("");setDraftFeedback(null);setFeedbackStatus("");setSidePanel("preview");setStatus("Template applied. Replace the placeholders before publishing.");
  }

  function changeBrandSafely(nextBrand: string) {
    if (nextBrand === brandId || !brands.some((brand) => brand.id === nextBrand) || loading) return;
    const hasWork = Boolean(draftId || caption.trim() || title.trim() || hashtags.trim() || sourceContent.trim() || media.length);
    if (hasWork && !window.confirm("Switch brands? Your current post stays with its original brand. Start a new post for the selected brand?")) return;
    setBrandId(nextBrand);
    setSelectedAccounts([]);
    setDraftId(null);
    setTitle(""); setCaption(""); setHashtags(""); setRationale("");
    setSourceContent(""); setSourceUrl(""); setPublishedLink(""); setMedia([]);
    setScheduleAt(""); setSavedScheduleAt(""); setIsScheduled(false);
    setPublishingResults(null); setFlowStep("compose");
    setAutoSaveState("idle"); setStatus("");
    setPreviewPlatform("instagram");setSidePanel("preview");setRewriteIntent("");setTemplateQuery("");
    publishRequestKey.current = null;
    publicationSubmitted.current=false;
    setSubmittedForPublish(false);
    savedSnapshot.current=null;
  }

  if(historicalPost)return <section className="bm-oh-panel p-5"><h1 className="text-xl font-semibold">Post history</h1><p className="mt-2 text-sm">This post has publishing history. Create a copy to edit it, or review its destinations in Publishing.</p><div className="mt-4 flex flex-wrap gap-4"><Link href={"/dashboard/content-studio?duplicateFrom="+encodeURIComponent(historicalPost)} className="rounded bg-[#0F52BA] px-3 py-2 text-white">Create a copy</Link><Link href="/dashboard/publishing/recovery">Publishing</Link><Link href="/dashboard/content">Library</Link></div></section>;

  if (!brands.length) {
    return (
      <main className="min-h-screen bg-zinc-50 p-8">
        <div className="mx-auto max-w-3xl rounded-2xl border bg-white p-8">
          <h1 className="text-2xl font-bold">Create</h1>
          <p className="mt-2 text-zinc-600">Create a brand first.</p>
          <Link href="/dashboard/brands" className="mt-5 inline-block rounded-lg bg-zinc-900 px-4 py-2 text-sm font-semibold text-white">Create brand</Link>
        </div>
      </main>
    );
  }

  return (
    <main className={`bm-content-studio bm-create-modal bm-studio-phase2 bm-publishing-composer ar-focused-composer min-w-0 overflow-x-hidden overflow-y-auto px-3 py-4 sm:px-6 sm:py-6 lg:px-8 ${onClose ? "fixed inset-0 z-[100] max-h-[100dvh] bg-slate-950/65 backdrop-blur-md" : "relative z-0 min-h-[calc(100dvh-6rem)] w-full bg-[#f3f5fb]"}`}> 
      <div className="bm-studio-phase2-frame mx-auto max-w-[1360px]">
        <header className="bm-studio-phase2-header flex items-center justify-between gap-4 border-b border-white/[0.07] pb-5">
          <div className="ar-composer-heading">
            {onClose ? <button type="button" onClick={onClose} className="inline-flex items-center gap-1 rounded-lg border border-violet-100 px-2.5 py-1.5 text-xs font-semibold text-violet-700 hover:bg-violet-50"><AppIcon name="x" size={13}/> Close</button> : <Link href={returnTo} className="inline-flex items-center gap-1 rounded-lg border border-violet-100 px-2.5 py-1.5 text-xs font-semibold text-violet-700 hover:bg-violet-50"><AppIcon name="arrow-left" size={13}/> Back</Link>}
            <h1 className="text-lg font-semibold tracking-tight">{draftId ? "Edit post" : "New post"}</h1>
            <span className="bm-studio-brand-note">{brandAccounts.length} connected</span>
            
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="bm-studio-brand-selector"><span>Brand</span>
              <select value={brandId} disabled={loading} onChange={(e) => changeBrandSafely(e.target.value)} className="max-w-[190px] rounded-xl border border-violet-100 bg-white px-3 py-2.5 text-sm font-semibold text-[#292644] outline-none" aria-label="Select post brand">
                {brands.map((brand) => <option key={brand.id} value={brand.id}>{brand.name}</option>)}
              </select>
            </label>
            <a href="/ideation-studio" target="_blank" rel="noopener noreferrer" aria-label="Open Plan Studio in a new tab" className="inline-flex items-center gap-1.5 rounded-xl border border-violet-200 bg-violet-50 px-3.5 py-2.5 text-xs font-semibold text-violet-800 transition duration-200 hover:-translate-y-0.5 hover:bg-violet-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-600"><AppIcon name="compass" size={13}/> Plan Studio</a>
            <Link href={brandId ? `/dashboard/design-studio?brandId=${encodeURIComponent(brandId)}` : "/dashboard/design-studio"} className="inline-flex items-center gap-1.5 rounded-xl border border-violet-100 bg-white px-3.5 py-2.5 text-xs font-semibold text-violet-700 hover:bg-violet-50"><AppIcon name="palette" size={13}/> Design Studio</Link>
            <Link href="/dashboard/calendar" className="inline-flex items-center gap-1.5 rounded-xl border border-violet-100 bg-white px-3.5 py-2.5 text-xs font-semibold text-violet-700 hover:bg-violet-50"><AppIcon name="calendar" size={13}/> Calendar</Link>
            <Link href="/dashboard/tools" className="inline-flex items-center gap-1.5 rounded-xl border border-violet-100 bg-white px-3.5 py-2.5 text-xs font-semibold text-violet-700 hover:bg-violet-50"><AppIcon name="folder" size={13}/> Media</Link>
            <Link href="/dashboard/content" className="inline-flex items-center gap-1.5 rounded-xl border border-violet-100 bg-white px-3.5 py-2.5 text-xs font-semibold text-violet-700 hover:bg-violet-50"><AppIcon name="layers" size={13}/> Library</Link>
          </div>
        </header>

        <div className="bm-studio-flow mt-6 space-y-4">
          <div className="bm-compose-grid ar-creative-compose-grid">
          <section className="bm-compose-editor rounded-[24px] border border-white/[0.08] bg-white/[0.025] p-5 shadow-[0_18px_55px_rgba(0,0,0,.14)] sm:p-7">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div>
                
                <h2 className="mt-1.5 text-xl font-semibold">Post content</h2>
                
              </div>
              <div className="flex items-center gap-3">
                <span role="status" className="ar-composer-save-state">{autoSaveState === "saving" ? "Saving…" : autoSaveState === "saved" ? "Saved" : autoSaveState==="error"?"Save failed — try Save draft": "Draft"}</span>
                <button type="button" onClick={() => setSidePanel("ai")} aria-pressed={sidePanel==="ai"} className="ar-composer-secondary inline-flex items-center gap-1.5"><AppIcon name="sparkles" size={13}/> Write with AI</button>
              </div>
            </div>
            <div className="bm-compose-connected-channels" aria-label="Networks connected to this brand">
              {brandAccounts.length ? <>
                <span className="bm-channel-heading">Destinations · {selectedAccounts.length} selected</span>
                <div className="bm-compose-channel-icons">
                  {brandAccounts.map(account=><button type="button" key={account.id} title={(platformLabel[account.platform]||account.platform)+" · "+(account.account_name||account.username||"Account")} aria-label={(platformLabel[account.platform]||account.platform)+" "+(account.account_name||account.username||"Account")} aria-pressed={selectedAccounts.includes(account.id)} disabled={loading||submittedForPublish||!availableAccounts.some(a=>a.id===account.id)} className="ar-composer-channel" onClick={()=>{toggleAccount(account.id);setPreviewPlatform(account.platform);}}><SocialPlatformIcon platform={account.platform} size={18}/><span>{account.account_name||account.username||platformLabel[account.platform]||account.platform}</span>{selectedAccounts.includes(account.id)&&<span aria-hidden="true" className="inline-flex"><AppIcon name="check" size={12}/></span>}</button>)}
                  <Link href={`/dashboard/social-accounts?brandId=${encodeURIComponent(brandId)}`} className="bm-compose-add-channel inline-flex items-center gap-1"><AppIcon name="plus" size={12}/> Connect</Link>
                </div>
              </> : <Link href={`/dashboard/social-accounts?brandId=${encodeURIComponent(brandId)}`} className="bm-compose-no-channel inline-flex items-center gap-1"><AppIcon name="plus" size={13}/> Connect a social account for this brand</Link>}
            </div>
            <textarea
              value={caption}
              onChange={(e) => {
                const value = blueskySelected
                  ? truncateGraphemes(e.target.value, BLUESKY_MAX_GRAPHEMES)
                  : e.target.value;
                setCaption(value);
              }}
              aria-label="Post caption" placeholder="Write your post…"
              className="bm-composer-caption mt-3 min-h-[140px] w-full resize-y rounded-2xl border border-white/[0.08] bg-black/10 p-5 text-sm leading-6 text-white outline-none placeholder:text-white/20 focus:border-violet-300/40 focus:ring-2 focus:ring-violet-300/10"
            />
            {brandId&&detectedLink&&!isScheduled&&!historicalPost&&<LinkMediaPicker key={brandId+":"+detectedLink} brandId={brandId} suggestedUrl={detectedLink} inline disabled={loading||submittedForPublish} onFile={file=>uploadFiles([file])}/>}
            <div className="mt-3">
              <label htmlFor="composer-hashtags" className="mb-1.5 block text-[11px] font-semibold text-white/45">Hashtags</label>
              <input id="composer-hashtags" value={hashtags} onChange={(e) => setHashtags(e.target.value)} placeholder="#yourbrand #campaign" className="w-full rounded-xl border border-white/[0.08] bg-black/10 px-3 py-2.5 text-xs text-white outline-none" />
            </div>
            <div className="mt-2 flex items-center justify-between gap-3 text-[11px]">
              <span className={blueskyCaptionTooLong ? "text-red-300" : "text-white/25"}>
                {blueskySelected
                  ? `Bluesky (including link): ${captionGraphemes}/${BLUESKY_MAX_GRAPHEMES}`
                  : `${captionGraphemes} characters`}
              </span>
              {blueskyCaptionTooLong && (
                <span className="font-semibold text-red-300">{blueskyValidation.error}</span>
              )}
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_auto]">
              {brandId&&<CloudFilePicker key={brandId} initialProvider={initialProvider} adobeConfig={adobeConfig} canvaAvailable={canvaAvailable} autoOpenDrive={autoOpenDrive} brandId={brandId} driveConfig={driveConfig} dropboxConfig={dropboxConfig} oneDriveConfig={oneDriveConfig} types={["image/jpeg","image/png","image/webp","video/mp4","video/quicktime","video/webm"]} maxBytes={driveConfig?25_000_000:3_900_000} disabled={loading||isScheduled||Boolean(historicalPost)||submittedForPublish} onAsset={attachLibraryAsset} onFile={file=>uploadFiles([file])} onLocal={()=>fileInput.current?.click()} allowLink={!detectedLink} linkUrl={detectedLink}/>}
              <input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp,video/mp4,video/quicktime,video/webm" multiple hidden onChange={(e) => uploadFiles(e.target.files)} />
              {media.length > 0 && (
                <div className="flex gap-2 overflow-x-auto rounded-2xl border border-white/[0.08] bg-black/10 p-2">
                  {media.map((item, index) => (
                    <div key={item.previewUrl || item.url || `${item.name}-${index}`} className="bm-studio-media-tile group relative min-w-0">
                      <div className="bm-studio-media-preview">
                        {isVideoMedia(item)
                          ? <video src={item.previewUrl || item.url} muted playsInline preload="metadata" aria-label={item.name} />
                          : <SafeImage src={item.previewUrl || item.url} alt={item.name} loading="lazy" referrerPolicy="no-referrer" />}
                        <span className="bm-studio-media-kind">{isVideoMedia(item) ? "VIDEO" : "IMAGE"}</span>
                      </div>
                      <span className="bm-studio-media-filename" title={item.name}>{item.name}</span>
                      {item.status !== "uploaded" && <span className="bm-studio-media-state" role="status">{item.error || item.status}</span>}
                      <div className="bm-studio-media-actions" aria-label={`Actions for ${item.name}`}>
                        <button type="button" aria-label={`Move ${item.name} earlier`} disabled={index === 0 || loading} onClick={() => moveMedia(index, -1)}><AppIcon name="arrow-left" size={12}/></button>
                        <button type="button" aria-label={`Move ${item.name} later`} disabled={index === media.length - 1 || loading} onClick={() => moveMedia(index, 1)}><AppIcon name="arrow-right" size={12}/></button>
                        <button type="button" aria-label={`Remove ${item.name}`} disabled={loading} onClick={() => removeMedia(item.url || item.previewUrl || "")}><AppIcon name="x" size={12}/></button>
                      </div>
                    </div>
                  ))}                </div>
              )}
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-3 rounded-xl border border-violet-200/70 bg-violet-50/70 px-3 py-2 text-xs text-slate-700">
              <label className="inline-flex cursor-pointer items-center gap-2 font-semibold text-[#292644]">
                <input type="checkbox" checked={evergreenEnabled} disabled={loading || submittedForPublish} onChange={(e) => setEvergreenEnabled(e.target.checked)} className="h-4 w-4 accent-[#6500D4]" />
                <span>Evergreen auto-repeat</span>
              </label>
              {evergreenEnabled && (
                <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-600">
                  <span>Every</span>
                  <select value={evergreenRepeatDays} disabled={loading || submittedForPublish} onChange={(e) => setEvergreenRepeatDays(Number(e.target.value))} className="rounded-lg border border-violet-200 bg-white px-2 py-1 text-xs font-semibold text-[#292644]">
                    <option value={14}>14 days</option>
                    <option value={21}>21 days</option>
                    <option value={30}>30 days</option>
                  </select>
                </label>
              )}
              {draftId && (evergreenEnabled || evergreenRemainingCycles > 0) && (
                <button type="button" disabled={loading} onClick={() => void pauseEvergreenAutomation()} className="rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800 hover:bg-amber-100 disabled:opacity-50">
                  Pause repeats
                </button>
              )}
              {nextQueuePreview && <span className="ml-auto text-[11px] text-slate-500">Next slot: <strong>{new Date(nextQueuePreview).toLocaleString()}</strong></span>}
            </div>
            <div className="bm-composer-actions ar-creative-composer-actions mt-4 flex flex-wrap gap-2 border-t border-violet-100 pt-4">
              <button type="button" onClick={() => void queueNextSlot()} disabled={loading||submittedForPublish} className="bm-action-primary inline-flex items-center gap-1.5 rounded-xl bg-[#6500D4] px-4 py-2.5 text-xs font-bold text-white"><AppIcon name="zap" size={14}/> Add to queue</button>
              <button type="button" onClick={() => setFlowStep("accounts")} disabled={loading||submittedForPublish} className="inline-flex items-center gap-1.5 rounded-xl border border-violet-200 bg-white px-4 py-2.5 text-xs font-bold text-[#292644]"><AppIcon name="check" size={14}/> Review &amp; publish</button>
              <button type="button" onClick={() => setFlowStep("schedule")} disabled={loading||submittedForPublish} className="inline-flex items-center gap-1.5 rounded-xl border border-violet-200 bg-violet-50 px-4 py-2.5 text-xs font-bold text-violet-800"><AppIcon name="calendar-check" size={14}/> Schedule</button>
              <button type="button" onClick={saveDraft} disabled={loading||isScheduled||submittedForPublish} className="inline-flex items-center gap-1.5 rounded-xl border border-violet-100 bg-white px-4 py-2.5 text-xs font-semibold text-[#6f6d86] disabled:opacity-50"><AppIcon name="file-text" size={14}/> Save draft</button>
            </div>
          </section>

          <aside className="bm-compose-preview ar-composer-side rounded-2xl border border-violet-100 bg-white px-4 py-3" aria-label="Post tools">
            <div className="ar-composer-tabs" role="group" aria-label="Composer panel">{(["preview","templates","ai"] as const).map(panel=><button key={panel} type="button" aria-pressed={sidePanel===panel} onClick={()=>setSidePanel(panel)}>{panel==="ai"?"AI Assistant":panel==="templates"?"Templates":"Preview"}</button>)}</div>
            {sidePanel==="templates"&&<div className="ar-composer-template-panel"><h2>Explore templates</h2><input value={templateQuery} onChange={e=>setTemplateQuery(e.target.value)} aria-label="Search templates" placeholder="Search templates" maxLength={100}/>{POST_TEMPLATES.filter(t=>(t.name+" "+t.category).toLowerCase().includes(templateQuery.toLowerCase())).map(t=><article key={t.id}><small>{t.category}</small><h3>{t.name}</h3><p>{t.body}</p><button type="button" disabled={loading||isScheduled||submittedForPublish} onClick={()=>applyTemplate(t)}>Use template</button></article>)}<Link href="/dashboard/create?tab=templates">Explore all templates</Link></div>}
            {sidePanel==="ai" && (
              <div className="ar-composer-assistant">
                <h2>AI Assistant</h2><div className="ar-composer-intents">{[{name:"Write more",prompt:"Continue the existing draft with useful relevant detail."},{name:"Rephrase",prompt:"Rephrase the existing draft without changing its meaning."},{name:"Shorten",prompt:"Make the existing draft shorter and retain key facts."},{name:"Expand",prompt:"Expand the existing draft with relevant detail, without inventing facts."},{name:"Improve CTA",prompt:"Improve the call to action while preserving factual claims."}].map(action=><button type="button" key={action.name} disabled={loading||!caption.trim()||isScheduled||submittedForPublish} aria-pressed={rewriteIntent===action.prompt&&aiTask==="rewrite"} onClick={()=>{setAiTask("rewrite");setRewriteIntent(action.prompt);}}>{action.name}</button>)}</div>{rewriteIntent&&aiTask==="rewrite"&&<p className="ar-composer-hint">{rewriteIntent}</p>}
                <label className="block text-xs font-semibold text-white/65" htmlFor="ai-source-content">Your idea</label>
                <textarea id="ai-source-content" value={sourceContent} onChange={(e) => setSourceContent(e.target.value)} placeholder="What should the post say?" className="mt-2 min-h-24 w-full rounded-xl border border-white/[0.08] bg-black/10 p-3 text-sm leading-6 text-white outline-none placeholder:text-white/20" />
                <label className="mt-3 block text-[11px] text-white/40">Creative task
                  <select value={aiTask} onChange={(e) => {setAiTask(e.target.value as typeof aiTask);setRewriteIntent("");}} className="mt-1 block w-full rounded-xl border border-white/[0.08] bg-[#11131a] px-3 py-3 text-xs text-white outline-none">
                    <option value="draft">Draft a post</option>
                    <option value="ideas">Generate content ideas</option>
                    <option value="rewrite">Improve my current draft</option>
                  </select>
                </label>
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  <label className="text-[11px] text-white/40">Write for
                    <select value={aiPlatform} onChange={(e) => setAiPlatform(e.target.value as typeof aiPlatform)} className="mt-1 block w-full rounded-xl border border-white/[0.08] bg-[#11131a] px-3 py-3 text-xs text-white outline-none">
                      {platforms.map((platform) => <option key={platform} value={platform}>{platformLabel[platform] || platform}</option>)}
                    </select>
                  </label>
                  <label className="text-[11px] text-white/40">Reference link (optional)
                    <input value={sourceUrl} onChange={(e) => setSourceUrl(e.target.value)} placeholder="https://…" className="mt-1 block w-full rounded-xl border border-white/[0.08] bg-black/10 px-3 py-3 text-xs text-white outline-none placeholder:text-white/20" />
                  </label>
                </div>
                <label className="mt-3 block text-xs">AI engine<select disabled={loading} value={writer} onChange={e=>setWriter(e.target.value as "cloud"|"local")} className="mt-1 block w-full rounded-xl border px-3 py-2"><option value="cloud">Cloudflare AI (administrator-approved pilot)</option><option value="local">Browser-local AI</option></select></label><button type="button" onClick={generate} disabled={loading || (!sourceContent.trim() && !(aiTask === "rewrite" && caption.trim()))} className="bm-action-primary mt-3 rounded-xl bg-white px-4 py-2.5 text-xs font-bold text-zinc-950 disabled:opacity-40">{loading ? "AI is working…" : aiTask === "ideas" ? "Generate ideas" : aiTask === "campaign" ? "Plan content series" : aiTask === "rewrite" ? "Improve draft" : "Generate a post"}</button>
                {loading&&localGenerating&&<button type="button" onClick={()=>localGeneration.current?.abort()} className="ml-2 rounded-xl border border-white/15 px-3 py-2 text-xs text-white/70">Stop AI</button>}<details className="mt-2 text-[11px] text-white/55"><summary className="cursor-pointer">AI details</summary><p className="mt-1">Cloudflare mode requires approved pilot access; local mode uses a model download. No automatic paid or local fallback. Review every output.</p></details>
                {aiIdeas.length > 0 && <div className="mt-3 space-y-2"><p className="text-[10px] font-bold uppercase tracking-wider text-violet-100/60">Suggested concepts</p>{aiIdeas.map((idea, index) => <button key={index} type="button" onClick={() => { setSourceContent(idea); setAiTask("draft"); }} className="block w-full rounded-xl border border-white/[0.08] bg-black/10 p-3 text-left text-xs leading-5 text-white/75 hover:border-violet-300/30">{idea}<span className="mt-1 block text-[10px] text-violet-200/50">Use this idea →</span></button>)}</div>}
                {rationale && <p className="mt-3 rounded-xl border border-violet-300/10 bg-violet-300/[0.04] p-3 text-xs leading-5 text-violet-100/60"><span className="font-semibold text-violet-100/80">Why this draft:</span> {rationale}</p>}
                {caption.trim() && <div className="mt-3 flex flex-wrap items-center gap-2">
                  <span className="mr-1 text-[10px] text-white/35">Draft quality</span>
                  <button type="button" onClick={() => sendDraftFeedback("positive")} disabled={loading || draftFeedback === "positive"} className="inline-flex items-center gap-1 rounded-lg border border-emerald-300/15 bg-emerald-300/[0.06] px-3 py-2 text-[10px] font-semibold text-emerald-100/75 disabled:opacity-40"><AppIcon name="thumbs-up" size={12}/> {draftFeedback === "positive" ? "Useful" : "Useful"}</button>
                  <button type="button" onClick={() => sendDraftFeedback("negative")} disabled={loading || draftFeedback === "negative"} className="inline-flex items-center gap-1 rounded-lg border border-white/[0.09] bg-white/[0.03] px-3 py-2 text-[10px] font-semibold text-white/55 disabled:opacity-40"><AppIcon name="thumbs-down" size={12}/> Needs improvement</button>
                  {feedbackStatus && <span aria-live="polite" className="text-[10px] text-white/40">{feedbackStatus}</span>}
                </div>}
              </div>
            )}
          {sidePanel==="preview"&&<section className="mt-3 rounded-[20px] border border-white/[0.08] bg-white/[0.025] p-4 shadow-[0_8px_24px_rgba(0,0,0,.06)] sm:p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                
                
                
              </div>
              <label className="text-xs text-white/40">Preview channel
                <select value={previewPlatform} onChange={(e) => setPreviewPlatform(e.target.value)} className="mt-1 block w-full rounded-xl border border-white/[0.09] bg-[#11131a] px-3 py-2.5 text-xs font-semibold text-white outline-none sm:min-w-40">
                  {networkOptions.map((platform) => <option key={platform.id} value={platform.id}>{platform.label}</option>)}
                </select>
              </label>
            </div>
            <div className="bm-composer-preview-body mt-3 grid gap-3">
              <div className="bm-social-feed-mockup mx-auto w-full max-w-[420px] overflow-hidden rounded-[22px] border border-white/[0.10] bg-[#101219] shadow-[0_20px_60px_rgba(0,0,0,.22)]">
                <div className="flex items-center gap-3 border-b border-white/[0.07] px-4 py-3">
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-violet-100 to-cyan-100 text-violet-700"><SocialPlatformIcon platform={previewPlatform} size={19} /></span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-white/85">{previewAccount?.account_name || previewAccount?.username || "Your account"}</p>
                    <p className="text-[10px] capitalize text-white/35">{networkOptions.find((platform) => platform.id === previewPlatform)?.label || previewPlatform} · Preview</p>
                  </div>
                  <span className="text-lg leading-none text-white/35">···</span>
                </div>
                {previewMedia ? (
                  <div className="ar-composer-preview-media relative mx-auto w-full overflow-hidden" style={{ aspectRatio: previewRatio[previewPlatform]?.ratio || "4 / 5" }}>
                    {isVideoMedia(previewMedia)
                       ? <video src={previewMedia.previewUrl || previewMedia.url} controls playsInline preload="metadata" aria-label="Preview of post video" className="h-full w-full object-contain" />
                       : <SafeImage src={previewMedia.previewUrl || previewMedia.url} alt="Preview of the post media" referrerPolicy="no-referrer" className="h-full w-full object-contain" />}
                    {previewMedia.status === "uploading" && <div className="absolute inset-0 flex items-center justify-center bg-black/55 text-xs font-semibold text-white">Uploading media…</div>}
                  </div>
                ) : (
                  <div className="ar-composer-preview-empty flex items-center justify-center px-3 text-center">
                    <div><span className="mx-auto flex h-7 w-7 items-center justify-center rounded-md border"><AppIcon name="plus" size={14}/></span><p className="mt-1 text-xs">No media selected</p></div>
                  </div>
                )}
                <div className="p-4">
                  <p className="ar-composer-hint">Illustrative network preview · actual platform layout may vary</p>
                  <p className="mt-3 whitespace-pre-wrap break-words text-xs leading-5 text-white/75">{caption.trim() || "Your caption will appear here as you write it."}</p>
                  {hashtags.trim() && <p className="mt-2 break-words text-xs leading-5 text-sky-300">{hashtags.split(/[\s,]+/).filter(Boolean).map((tag) => tag.startsWith("#") ? tag : `#${tag}`).join(" ")}</p>}
                </div>
              </div>
              <details className="ar-composer-preview-tips"><summary>Canvas & publishing checklist</summary>
                <p className="text-[11px]">Recommended canvas</p>
                <p className="mt-2 text-sm font-semibold text-white/80">{previewRatio[previewPlatform]?.label || "Portrait · 4:5"}</p>
                <details className="mt-2 text-[11px] text-white/45"><summary className="cursor-pointer">Image tips</summary><p className="mt-1">Keep important text away from edges. Platforms may crop previews.</p></details>
                <div className="mt-4 border-t border-white/[0.07] pt-3">
                  <p className="text-[10px] font-semibold text-white/45">Checklist</p>
                  <p className="mt-2 text-[11px] leading-5 text-white/35">{caption.trim() ? "✓ Caption added" : "○ Add a caption"}<br />{previewMedia ? "✓ Media selected" : "○ Add media if needed"}<br />{selectedAccounts.some((id) => accounts.find((account) => account.id === id)?.platform === previewPlatform) ? "✓ This channel is selected" : "○ Select this channel to publish there"}</p>
                </div>
              </details>
            </div>
          </section>}
          </aside>
          </div>

          {flowStep !== "compose" && (
          <section className="bm-compose-account-step rounded-[24px] border border-white/[0.08] bg-white/[0.025] p-5 shadow-[0_18px_55px_rgba(0,0,0,.12)] sm:p-7">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-cyan-200/50">Destinations</p>
                <h2 className="mt-1.5 text-xl font-semibold">Select accounts</h2>
                
              </div>
              {availableAccounts.length > 0 && (
                <button type="button" onClick={selectAll} className="self-start rounded-xl border border-white/[0.09] bg-white/[0.035] px-3 py-2 text-xs font-semibold text-white/65 hover:bg-white/[0.07] sm:self-auto">
                  {allSelected ? "Clear selection" : "Select all accounts"}
                </button>
              )}
            </div>
            <div className="bm-compose-destination-summary" role="status">
              <strong>{brands.find((brand) => brand.id === brandId)?.name ?? "Brand"}</strong>
              <span>{selectedAccounts.length} of {availableAccounts.length} connected destinations selected</span>
              {unavailableAccounts > 0 && <Link href={`/dashboard/social-accounts?brandId=${encodeURIComponent(brandId)}`}>{unavailableAccounts} need reconnection ↗</Link>}
            </div>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {brandAccounts.length ? brandAccounts.map((account) => (
                <label key={account.id} data-selected={selectedAccounts.includes(account.id)} data-unavailable={account.status !== "connected" || (account.platform === "youtube" && !youtubePublishingEnabled)} className="bm-compose-destination flex cursor-pointer items-center gap-3 rounded-2xl border border-white/[0.07] bg-black/10 p-3.5 hover:border-white/[0.14]">
                  <input type="checkbox" disabled={account.status !== "connected" || (account.platform === "youtube" && !youtubePublishingEnabled)} checked={selectedAccounts.includes(account.id)} onChange={() => toggleAccount(account.id)} className="h-4 w-4 accent-violet-400" />
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-violet-100 bg-violet-50 text-violet-700"><SocialPlatformIcon platform={account.platform} size={21} /></span>
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-white/80">{platformLabel[account.platform] || account.platform}</span>
                    <span className="block truncate text-[11px] text-white/30">{account.account_name || account.username || "Account"}</span>
                    {account.status !== "connected" && <span className="bm-compose-unavailable">Reconnect required · {account.status}</span>}
                    {account.platform === "youtube" && !youtubePublishingEnabled &&
                      <span className="bm-compose-unavailable">YouTube video publishing pending Google approval and a private test</span>}
                    {account.status === "connected" && capMap[account.platform] && !capMap[account.platform].publishing && account.platform !== "youtube" && (
                      <span className="bm-compose-unavailable">{capabilityBadgeText(capMap[account.platform])} · {capMap[account.platform].note}</span>
                    )}
                  <details className="text-[10px] text-amber-200/65"><summary className="cursor-pointer">Account ID</summary>{account.provider_account_id}</details>
                  </span>
                </label>
              )) : (
                <div className="rounded-2xl border border-dashed border-white/10 p-5 sm:col-span-2">
                  <p className="text-sm text-white/45">No social accounts are connected yet.</p>
                  <Link href={`/dashboard/social-accounts?brandId=${encodeURIComponent(brandId)}`} className="mt-2 inline-block text-xs font-semibold text-white/75 hover:text-white">Connect an account →</Link>
                </div>
              )}
            </div>
          </section>
          )}

          {flowStep === "accounts" && (
          <section className="rounded-[24px] border border-violet-200 bg-violet-50 p-5 sm:p-6">
            <div className="flex items-center justify-between gap-3">
              <div><h2 className="text-base font-semibold text-[#25213f]">Ready to publish?</h2><p className="mt-1 text-xs text-[#77768f]">{selectedAccounts.length} account{selectedAccounts.length === 1 ? "" : "s"} selected</p></div>
              <button type="button" onClick={() => setFlowStep("compose")} className="rounded-lg border border-violet-200 bg-white px-3 py-2 text-xs font-semibold text-violet-700">Back</button>
            </div>
            <button onClick={publishEverywhere} disabled={loading || !selectedAccounts.length || blueskyCaptionTooLong} className="bm-action-primary mt-4 w-full rounded-xl bg-white px-5 py-3 text-sm font-bold text-zinc-950 disabled:cursor-not-allowed disabled:opacity-40">{loading ? "Publishing…" : "Publish to selected accounts"}</button>
          </section>
          )}

          {flowStep === "schedule" && (
          <section className="rounded-[24px] border border-cyan-200 bg-cyan-50 p-5 sm:p-6">
            <div className="flex items-center justify-between gap-3"><div><h2 className="text-base font-semibold text-[#25213f]">Schedule post</h2></div><button type="button" onClick={() => setFlowStep("compose")} className="rounded-lg border border-cyan-200 bg-white px-3 py-2 text-xs font-semibold text-cyan-800">Back</button></div>
            {(() => {
              const recommended = topBestTimeSlots(bestTimeSlots.filter((s) => s.brand_id === brandId), 3);
              if (!recommended.length) return null;
              return (
                <div className="mt-3 rounded-xl border border-cyan-200 bg-white p-3">
                  <p className="text-[11px] font-semibold text-cyan-900">Best historical posting slots (from your published posts)</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {recommended.map((slot) => (
                      <button
                        key={`${slot.platform}-${slot.dow}-${slot.hour}`}
                        type="button"
                        onClick={() => setScheduleAt(nextLocalDateTimeForUtcSlot(slot.dow, slot.hour))}
                        className="rounded-lg border border-cyan-200 bg-cyan-50 px-2.5 py-1.5 text-xs font-semibold text-cyan-900 hover:bg-cyan-100"
                      >
                        {slot.platform}: {slot.label} ({slot.published_posts})
                      </button>
                    ))}
                  </div>
                </div>
              );
            })()}
            <label className="mt-4 block text-xs font-semibold text-[#6f6d86]">Date and time (local)</label>
            <input type="datetime-local" min={minScheduleDateTime || undefined} value={scheduleAt} onChange={(e) => setScheduleAt(e.target.value)} className="mt-2 w-full rounded-xl border border-violet-100 bg-white px-3 py-3 text-sm text-[#292644]" />
            
            <button onClick={async () => { setLoading(true); setStatus("Scheduling…"); try { await scheduleContent(); } catch (error) { setStatus(error instanceof Error ? error.message : "Scheduling failed."); } finally { setLoading(false); } }} disabled={loading || !selectedAccounts.length || !scheduleAt || blueskyCaptionTooLong} className="bm-action-primary mt-4 w-full rounded-xl bg-white px-5 py-3 text-sm font-bold text-zinc-950 disabled:opacity-40">{loading ? "Scheduling…" : "Confirm schedule"}</button>
          </section>
          )}

          <details className="ar-composer-more-options">
            <summary className="cursor-pointer text-xs font-semibold">More options</summary>
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              <input value={publishedLink} onChange={(e) => setPublishedLink(e.target.value)} placeholder="Link to share (optional)" className="rounded-xl border border-white/[0.08] bg-black/10 px-3 py-3 text-xs text-white outline-none" />
              <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Internal title (optional)" className="rounded-xl border border-white/[0.08] bg-black/10 px-3 py-3 text-xs text-white outline-none" />
              <input value={objective} onChange={(e) => setObjective(e.target.value)} placeholder="Goal (optional)" className="rounded-xl border border-white/[0.08] bg-black/10 px-3 py-3 text-xs text-white outline-none" />
            </div>
          </details>

          {flowStep === "legacy" && (
          <section className="rounded-[24px] border border-violet-300/[0.12] bg-violet-300/[0.04] p-5 sm:p-7">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-violet-200/50">3 · Publish</p>
                <h2 className="mt-1.5 text-xl font-semibold">Ready?</h2>
                <p className="mt-1 text-xs text-white/40">{selectedAccounts.length} selected</p>
              </div>
              <div className="flex w-full flex-col gap-2 sm:w-auto sm:min-w-56">
                <button onClick={publishEverywhere} disabled={loading || !selectedAccounts.length || blueskyCaptionTooLong} className="bm-action-primary w-full rounded-2xl bg-white px-6 py-3.5 text-sm font-bold text-zinc-950 shadow-[0_10px_35px_rgba(255,255,255,.07)] disabled:cursor-not-allowed disabled:opacity-40">
                  {loading ? "Publishing…" : "Publish now"}
                </button>
                <button onClick={saveDraft} disabled={loading || isScheduled} className="w-full rounded-xl border border-white/[0.09] bg-white/[0.025] px-4 py-2.5 text-xs font-semibold text-white/65 disabled:opacity-40">{isScheduled ? "Already scheduled" : "Save for later"}</button>
              </div>
            </div>
          </section>
          )}

          {flowStep === "legacy" && (
          <details className="rounded-[24px] border border-white/[0.08] bg-white/[0.025] p-5 sm:p-7">
            <summary className="cursor-pointer list-none text-sm font-semibold text-white/75">🕒 Schedule for later</summary>
            <div className="mt-5 flex flex-col gap-3 sm:flex-row">
              <div className="flex-1">
                <label htmlFor="schedule-panel" className="mb-1.5 block text-xs text-white/45">Date and time (your local time)</label>
                <input id="schedule-panel" type="datetime-local" min={minScheduleDateTime || undefined} value={scheduleAt} onChange={(e) => setScheduleAt(e.target.value)} className="w-full rounded-xl border border-white/[0.08] bg-black/10 px-3 py-3 text-sm text-white outline-none [color-scheme:dark]" />
                <p className="mt-2 text-[11px] text-white/30">{selectedAccounts.length ? `Will publish to ${selectedAccounts.length} selected account${selectedAccounts.length === 1 ? "" : "s"}.` : "Select at least one account before scheduling."}</p>
              </div>
              <button onClick={async () => { setLoading(true); setStatus("Scheduling…"); try { await scheduleContent(); } catch (error) { setStatus(error instanceof Error ? error.message : "Scheduling failed."); } finally { setLoading(false); } }} disabled={loading || !selectedAccounts.length || blueskyCaptionTooLong} className="bm-action-primary rounded-xl border border-white/[0.09] bg-white/[0.035] px-5 py-3 text-sm font-semibold text-white/75 disabled:opacity-40">Schedule post</button>
            </div>
          </details>
          )}

          {publishingResults && (
            <section className="rounded-[24px] border border-white/[0.08] bg-white/[0.025] p-5 sm:p-7">
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-white/30">Result</p>
              <h2 className="mt-1.5 text-lg font-semibold">{publishingResults.every((item) => item.status === "published") ? "Published successfully" : "Publishing results"}</h2>
              <div className="mt-4 grid gap-2 sm:grid-cols-2">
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
              <Link href="/dashboard/content?status=published" className="mt-4 inline-flex rounded-xl bg-white px-4 py-2.5 text-xs font-bold text-zinc-950">View published posts</Link>
            </section>
          )}

          {status && (
            <div aria-live="polite" role="status" className={`rounded-2xl border border-white/[0.08] bg-white/[0.025] p-4 text-xs leading-5 text-white/55 ${isScheduled && status.startsWith("Scheduled for") ? "bm-schedule-success" : ""}`}>{status}</div>
          )}
        </div>
      </div>
    </main>
  );
}