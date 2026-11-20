// P1 publishing adapter capabilities, not proof of live provider certification.
// Keep limits aligned with the code paths in social-publishing.ts.
export type PublishingMediaKind = "text" | "image" | "video";
export type PublishingAdapterCapability = {
  platform: string;
  displayName: string;
  textOnly: boolean;
  minImages: number;
  maxImages: number;
  imageExtensions: readonly string[];
  videoSupported: boolean;
  maxVideos: number;
  notes: string;
};

export const PUBLISHING_ADAPTER_CAPABILITIES: readonly PublishingAdapterCapability[] = [
  {
    platform: "facebook", displayName: "Facebook Pages", textOnly: true,
    minImages: 0, maxImages: 20, imageExtensions: ["jpg","jpeg","png","gif"],
    videoSupported: true, maxVideos: 1,
    notes: "Page text and photo feeds. Single MP4 video pilot is gated pending Meta approval and live tests.",
  },
  {
    platform: "instagram", displayName: "Instagram Professional", textOnly: false,
    minImages: 1, maxImages: 10, imageExtensions: ["jpg","jpeg"],
    videoSupported: true, maxVideos: 1,
    notes: "Single JPEG and 2–10 JPEG carousels. MP4 Reels have a pilot adapter, disabled until live certification; stories are not supported.",
  },
  {
    platform: "linkedin", displayName: "LinkedIn", textOnly: true,
    minImages: 0, maxImages: 20, imageExtensions: ["jpg","jpeg","png","gif"],
    videoSupported: true, maxVideos: 1,
    notes: "Text/images and gated MP4 Videos API pilot. LinkedIn access and live upload certification pending.",
  },
  {
    platform: "x", displayName: "X", textOnly: true,
    minImages: 0, maxImages: 4, imageExtensions: ["jpg","jpeg","png","gif"],
    videoSupported: false, maxVideos: 0,
    notes: "Text or up to four images via OAuth 2 media upload. Provider character limits still apply.",
  },
  {
    platform: "bluesky", displayName: "Bluesky", textOnly: true,
    minImages: 0, maxImages: 4, imageExtensions: ["jpg","jpeg","png","webp"],
    videoSupported: false, maxVideos: 0,
    notes: "300 grapheme max; images 2 MB max each. Video not implemented.",
  },
  {
    platform: "threads", displayName: "Threads", textOnly: true,
    minImages: 0, maxImages: 10, imageExtensions: ["jpg","jpeg","png"],
    videoSupported: true, maxVideos: 1,
    notes: "Text, image carousels and a gated single-MP4 video pilot. Provider testing pending.",
  },
  {
    platform: "pinterest", displayName: "Pinterest image Pins (pilot)",
    textOnly: false, minImages: 1, maxImages: 1, imageExtensions: ["jpg","jpeg","png"],
    videoSupported: false, maxVideos: 0,
    notes: "One saved JPEG/PNG image per Pin. A user-selected board and Pinterest OAuth authorization are required. Publishing is gated until setup and provider acceptance are verified.",
  },
  {
    platform: "youtube", displayName: "YouTube Shorts (pilot)", textOnly: false,
    minImages: 0, maxImages: 0, imageExtensions: [],
    videoSupported: true, maxVideos: 1,
    notes: "Pilot: one MP4/MOV/WebM video, 64 MB BrandMind limit, private upload only. Google consent, API audit and a real test are required; Shorts classification is controlled by YouTube.",
  },
  {
    platform: "tiktok", displayName: "TikTok", textOnly: false,
    minImages: 0, maxImages: 0, imageExtensions: [],
    videoSupported: true, maxVideos: 1,
    notes: "Gated MP4 direct-post pilot. TikTok developer verification and live upload testing pending.",
  },
] as const;

export function getPublishingAdapterCapability(platform: string): PublishingAdapterCapability | null {
  return PUBLISHING_ADAPTER_CAPABILITIES.find((value)=>value.platform===platform.toLowerCase()) ?? null;
}

export function detectMediaExtension(url: string): string | null {
  try {
    const pathname = new URL(url).pathname.toLowerCase();
    const match = /\.([a-z0-9]+)$/.exec(pathname);
    return match?.[1] ?? null;
  } catch {
    return null;
  }
}

export function unsupportedKnownImageExtensions(platform: string, urls: readonly string[]): string[] {
  const cap = getPublishingAdapterCapability(platform);
  if (!cap) return [];
  const knownImageExtensions = new Set(["jpg","jpeg","png","gif","webp","avif","heic","bmp","tif","tiff"]);
  return [...new Set(urls.map(detectMediaExtension).filter((extension):extension is string =>
    extension !== null && knownImageExtensions.has(extension) && !cap.imageExtensions.includes(extension)
  ))];
}
