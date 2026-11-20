import { inspectBlueskyText } from "./bluesky-text";
import { validateInstagramReelSelection } from "./instagram-reels";
import { validateVideoPilot } from "./video-publishing-pilots";
import { getPublishingAdapterCapability, unsupportedKnownImageExtensions } from "./publishing-capabilities";

export const SUPPORTED_PUBLISHING_PLATFORMS = [
  "facebook", "instagram", "linkedin", "x", "bluesky", "tiktok", "threads", "youtube", "pinterest",
] as const;

export type PublishingPlatform = typeof SUPPORTED_PUBLISHING_PLATFORMS[number];
export type PublishingPreflightResult =
  | { valid: true }
  | { valid: false; code: string; message: string };

type PreflightInput = {
  platform: string;
  caption: string;
  mediaUrls: readonly string[];
};

function failure(code: string, message: string): PublishingPreflightResult {
  return { valid: false, code, message };
}

function mediaKind(url: string): "image" | "video" | "unknown" {
  try {
    const path = new URL(url).pathname.toLowerCase();
    if (/\.(mp4|mov|webm|m4v)$/.test(path)) return "video";
    if (/\.(jpg|jpeg|png|webp|gif|avif|heic)$/.test(path)) return "image";
  } catch {
    // URL validation happens separately below.
  }
  return "unknown";
}

// This is a deterministic API-side gate, not proof of provider authorization
// or upload readiness. The provider must still validate actual media bytes.
export function validatePublishingPreflight(input: PreflightInput): PublishingPreflightResult {
  const platform = input.platform.toLowerCase();
  if (!SUPPORTED_PUBLISHING_PLATFORMS.some((value) => value === platform)) {
    return failure("PUBLISHING_NOT_IMPLEMENTED", `Publishing to ${input.platform} is not implemented yet.`);
  }

  const media = input.mediaUrls.filter((url) => typeof url === "string" && url.trim().length > 0);
  for (const url of media) {
    try {
      const parsed = new URL(url);
      if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
        return failure("MEDIA_URL_INVALID", "Upload media to stable HTTP(S) storage before publishing.");
      }
    } catch {
      return failure("MEDIA_URL_INVALID", "Upload media to stable HTTP(S) storage before publishing.");
    }
  }

  if (platform === "bluesky") {
    const text = inspectBlueskyText(input.caption);
    if (!text.valid) return failure("BLUESKY_TEXT_TOO_LONG", text.error ?? "Bluesky post exceeds the supported text limit.");
    if (media.length > 4) return failure("BLUESKY_MEDIA_LIMIT", "Bluesky posts can contain at most four images.");
  }
  if (platform === "instagram") {
    const videoSelected=media.some(url=>mediaKind(url)==="video");
    if (videoSelected) {
      const reel=validateInstagramReelSelection(media, process.env.INSTAGRAM_REELS_PUBLISHING_ENABLED==="true");
      if (!reel.valid) return failure(reel.code,reel.message);
    } else {
      if (media.length === 0) return failure("INSTAGRAM_MEDIA_REQUIRED", "Instagram requires at least one image or one Reel video.");
      if (media.length > 10) return failure("INSTAGRAM_MEDIA_LIMIT", "Instagram carousels support at most ten images in BrandMind.");
    }
  }
  if (["facebook","threads","linkedin"].includes(platform)&&media.some(url=>mediaKind(url)==="video")) {
    const check=validateVideoPilot(platform as "facebook"|"threads"|"linkedin",media);
    if(!check.valid)return failure(check.code,check.message);
  }
  if (platform === "x" && media.length > 4) {
    return failure("X_MEDIA_LIMIT", "BrandMind's X image publisher supports at most four images per post.");
  }
  if (platform === "facebook" && media.length > 20) {
    return failure("FACEBOOK_MEDIA_LIMIT", "BrandMind allows at most 20 images per Facebook post; split the collection into separate posts.");
  }
  if (platform === "linkedin" && media.length > 20) {
    return failure("LINKEDIN_MEDIA_LIMIT", "BrandMind's LinkedIn image publisher supports at most 20 images per post.");
  }
  if (platform === "threads") {
    if (!input.caption.trim()) return failure("THREADS_TEXT_REQUIRED", "A Threads post requires text.");
    if (Array.from(input.caption).length > 500) return failure("THREADS_TEXT_TOO_LONG", "Threads supports up to 500 characters in this adapter.");
    if (media.length > 10) return failure("THREADS_MEDIA_LIMIT", "Threads supports at most ten images in one carousel.");
    // Threads MP4 is gated before these text and image checks.
    if (media.some((url) => mediaKind(url) === "unknown")) return failure("THREADS_IMAGE_FORMAT", "Threads requires image URLs ending in .jpg, .jpeg or .png.");
  }
  if (platform === "pinterest") {
    if (process.env.PINTEREST_PUBLISHING_ENABLED !== "true") {
      return failure("PINTEREST_PUBLISHING_NOT_CERTIFIED",
        "Pinterest can be connected, but publishing is disabled until Pinterest approval and an end-to-end test are completed.");
    }
    if (media.length !== 1 || mediaKind(media[0]) !== "image" ||
        !/\.(jpg|jpeg|png)$/i.test(new URL(media[0]).pathname)) {
      return failure("PINTEREST_IMAGE_REQUIRED",
        "Pinterest image Pin publishing needs exactly one saved JPEG or PNG image.");
    }
    if (Array.from(input.caption).length > 500) {
      return failure("PINTEREST_DESCRIPTION_TOO_LONG", "Pinterest Pin descriptions must be 500 characters or shorter.");
    }
  }
  if (platform === "youtube") {
    if (process.env.YOUTUBE_PUBLISHING_ENABLED !== "true") {
      return failure("YOUTUBE_UPLOADS_NOT_CERTIFIED",
        "YouTube video publishing is currently disabled in BrandMind. Your channel connection may still work, but uploading is not enabled until Google authorization and a supervised private-upload test pass. Open Social Accounts → YouTube → Check setup. No video has been uploaded.");
    }
    if (media.length !== 1 || mediaKind(media[0]) !== "video") {
      return failure("YOUTUBE_SINGLE_VIDEO_REQUIRED",
        "YouTube Shorts upload requires one stored MP4, MOV or WebM video. Image and text-only uploads are not supported.");
    }
    if (input.caption.length > 5000) {
      return failure("YOUTUBE_DESCRIPTION_TOO_LONG", "YouTube video descriptions must be 5,000 characters or shorter.");
    }
  }
  if (platform === "tiktok") {
    const check=validateVideoPilot("tiktok",media);
    if(!check.valid)return failure(check.code,check.message);
  }

  // These BrandMind adapters currently publish images only. Reject known
  // video URLs before scheduling, rather than silently sending to image APIs.
  if (!["tiktok","youtube","instagram","facebook","threads","linkedin"].includes(platform) && media.some((url) => mediaKind(url) === "video")) {
    return failure("VIDEO_NOT_IMPLEMENTED", `Video publishing on ${platform} is not supported in BrandMind yet.`);
  }
  const unsupported = unsupportedKnownImageExtensions(platform, media);
  if (unsupported.length) {
    const capability = getPublishingAdapterCapability(platform);
    return failure(
      platform.toUpperCase() + "_MEDIA_FORMAT",
      platform === "instagram"
        ? "Instagram image publishing requires JPEG (.jpg/.jpeg). Convert PNG, WebP, GIF or other images to JPEG before scheduling."
        : "This " + platform + " adapter cannot upload " + unsupported.join(", ") +
          " images. Supported formats: " + (capability?.imageExtensions.join(", ") || "none") + ".",
    );
  }
  return { valid: true };
}
