import { getPublishingAdapterCapability } from "@/lib/social/publishing-capabilities";
import { readImageDimensions, assessInstagramImage } from "./image-dimensions";

export type MediaReadinessStatus = "ready" | "blocked" | "unverified";
export type MediaSignature = "jpeg" | "png" | "webp" | "gif" | "mp4" | "webm" | "mov" | "unknown";
export type MediaReadinessItem = {
  index: number;
  status: MediaReadinessStatus;
  code: string;
  message: string;
  kind: MediaSignature | null;
  byteLength: number | null;
  width?: number | null;
  height?: number | null;
};
export type MediaReadinessReport = {
  platform: string;
  status: MediaReadinessStatus;
  ready: number;
  blocked: number;
  unverified: number;
  items: MediaReadinessItem[];
};

type ProbeOptions = {
  storageOrigin?: string | null;
  fetchImpl?: typeof fetch;
};

function result(index: number, status: MediaReadinessStatus, code: string, message: string,
  kind: MediaSignature | null = null, byteLength: number | null = null): MediaReadinessItem {
  return { index, status, code, message, kind, byteLength };
}

export function sniffMediaSignature(bytes: Uint8Array): MediaSignature {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpeg";
  if (bytes.length >= 8 && [137,80,78,71,13,10,26,10].every((b,i)=>bytes[i]===b)) return "png";
  const ascii = (offset: number, text: string) =>
    bytes.length >= offset + text.length &&
    [...text].every((c,i)=>bytes[offset+i]===c.charCodeAt(0));
  if (ascii(0,"RIFF") && ascii(8,"WEBP")) return "webp";
  if (ascii(0,"GIF89a") || ascii(0,"GIF87a")) return "gif";
  if (ascii(0,"\u001aE\u00df\u00a3")) return "webm";
  if (ascii(4,"ftyp")) return ascii(8,"qt  ") ? "mov" : "mp4";
  return "unknown";
}

export function isTrustedMediaStorageUrl(rawUrl: string, storageOrigin: string | null | undefined): boolean {
  if (!storageOrigin) return false;
  try {
    const url = new URL(rawUrl);
    const configured = new URL(storageOrigin);
    // A strict first-party host + bucket path prevents server-side request
    // forgery. No suffix matching, alternate ports or redirect-following.
    return configured.protocol === "https:" &&
      url.protocol === "https:" &&
      url.origin === configured.origin &&
      url.username === "" && url.password === "" &&
      url.port === "" && url.hostname.endsWith(".supabase.co") &&
      url.pathname.startsWith("/storage/v1/object/public/brandmind-media/") &&
      url.pathname.length > "/storage/v1/object/public/brandmind-media/".length &&
      !/%2f|%5c|%00/i.test(url.pathname);
  } catch { return false; }
}

function platformMaxBytes(platform: string, isVideo=false): number {
  // Conservative BrandMind adapter guard, not a claim about every provider tier.
  if (platform === "bluesky") return 2 * 1024 * 1024;
  if (platform === "x") return 5 * 1024 * 1024;
  if (platform === "youtube") return 64 * 1024 * 1024;
  if (platform === "pinterest") return 10 * 1024 * 1024;
  if (platform === "instagram") return (isVideo ? 64 : 8) * 1024 * 1024;
  if(isVideo&&["facebook","linkedin","threads","tiktok"].includes(platform))return 64*1024*1024;
  if (platform === "linkedin") return 20 * 1024 * 1024;
  if (platform === "facebook") return 30 * 1024 * 1024;
  return 512 * 1024 * 1024;
}

function sizeFromHeaders(response: Response): number | null {
  const range = response.headers.get("content-range");
  const match = range && /bytes\s+\d+-\d+\/(\d+)$/i.exec(range);
  const raw = match?.[1] ?? (response.status === 200 ? response.headers.get("content-length") : null);
  if (!raw || !/^\d+$/.test(raw)) return null;
  const n = Number(raw);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}

async function sampleFirstBytes(response: Response): Promise<Uint8Array> {
  if (!response.body) return new Uint8Array();
  const reader = response.body.getReader();
  const limit = 8192; // Enough for most JPEG SOF headers without downloading media.
  const result = new Uint8Array(limit);
  let total = 0;
  try {
    while (total < limit) {
      const part = await reader.read();
      if (part.done || !part.value?.length) break;
      const taken = Math.min(part.value.length, limit - total);
      result.set(part.value.subarray(0, taken), total);
      total += taken;
    }
    return result.subarray(0, total);
  } finally { await reader.cancel().catch(()=>undefined); }
}

export function isEphemeralExternalMediaUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.toLowerCase();
    const path = parsed.pathname.toLowerCase();
    if (host === "at.adobe.com") return true;
    if (host === "photoshop-api.adobe.io" && path.includes("/short-url/")) return true;
    return false;
  } catch {
    return false;
  }
}

export async function inspectMediaForPlatform(input: {
  platform: string;
  mediaUrls: readonly string[];
}, options: ProbeOptions = {}): Promise<MediaReadinessReport> {
  const platform = input.platform.toLowerCase();
  const capability = getPublishingAdapterCapability(platform);
  if (!capability) return {
    platform, status:"blocked", ready:0, blocked:1, unverified:0,
    items:[result(0,"blocked","PLATFORM_UNSUPPORTED","No publishing adapter is available.")],
  };
  if (input.mediaUrls.length > 20) return {
    platform, status:"blocked", ready:0, blocked:1, unverified:0,
    items:[result(0,"blocked","MEDIA_BATCH_LIMIT","Media readiness is limited to 20 files per post.")],
  };
  const storageOrigin = options.storageOrigin === undefined
    ? (process.env.NEXT_PUBLIC_SUPABASE_URL ?? process.env.SUPABASE_URL ?? null)
    : options.storageOrigin;
  const fetchImpl = options.fetchImpl ?? fetch;
  const items = await Promise.all(input.mediaUrls.map(async (raw, index) => {
    let parsed: URL;
    try { parsed = new URL(raw); }
    catch { return result(index,"blocked","MEDIA_URL_INVALID","Media URL is invalid."); }
    if (parsed.protocol !== "https:" || parsed.username || parsed.password || parsed.port) {
      return result(index,"blocked","MEDIA_URL_INVALID","Media must use a public HTTPS URL without embedded credentials or a custom port.");
    }
    if (isEphemeralExternalMediaUrl(raw)) {
      return result(
        index,
        "blocked",
        "EPHEMERAL_MEDIA_URL_BLOCKED",
        "Temporary Adobe/provider short links expire and often reject social platform fetches. Export or upload the file into BrandMind Media Library before publishing.",
      );
    }
    if (!isTrustedMediaStorageUrl(raw, storageOrigin)) {
      return result(index,"unverified","EXTERNAL_MEDIA_UNVERIFIED",
        "External media was not fetched for safety. Upload it to BrandMind media storage for byte-level verification.");
    }
    try {
      const response = await fetchImpl(raw, {
        method:"GET", redirect:"manual", cache:"no-store",
        headers:{ Range:"bytes=0-8191", Accept:"*/*" },
        signal:AbortSignal.timeout(6000),
      });
      if (response.status >= 300 && response.status < 400) {
        return result(index,"blocked","MEDIA_REDIRECT","The stored media redirects instead of serving its bytes directly.");
      }
      if (response.status === 403 || response.status === 404) {
        return result(index,"blocked","MEDIA_UNAVAILABLE","The stored media is not publicly accessible (403/404).");
      }
      if (response.status !== 200 && response.status !== 206) {
        return result(index,"unverified","MEDIA_PROBE_HTTP_ERROR","The storage host returned an unexpected response; readiness is not verified.");
      }
      const size = sizeFromHeaders(response);
      const bytes = await sampleFirstBytes(response);
      const signature = sniffMediaSignature(bytes);
      if (signature === "unknown") return result(index,"blocked","MEDIA_BYTES_UNRECOGNIZED",
        "The stored file is not a recognizable supported image or video.",signature,size);
      const reported = (response.headers.get("content-type") ?? "").split(";")[0].toLowerCase().trim();
      const expected = signature === "jpeg" ? "image/jpeg"
        : signature === "png" ? "image/png"
        : signature === "webp" ? "image/webp"
        : signature === "gif" ? "image/gif"
        : signature === "webm" ? "video/webm"
        : signature === "mov" ? "video/quicktime" : "video/mp4";
      if (reported && !["application/octet-stream","binary/octet-stream",expected].includes(reported)) {
        return result(index,"blocked","MEDIA_MIME_MISMATCH",
          "The media metadata disagrees with the file's actual format.",signature,size);
      }
      const isVideo = ["mp4","mov","webm"].includes(signature);
      if (isVideo ? !capability.videoSupported :
          !capability.imageExtensions.includes(signature === "jpeg" ? "jpg" : signature)) {
        return result(index,"blocked","MEDIA_FORMAT_UNSUPPORTED",
          "The actual file format ("+signature+") is not supported by the "+capability.displayName+" adapter.",signature,size);
      }
      // Unlike a filename check, this catches portrait/landscape dimensions
      // that Meta would reject after BrandMind has already started publishing.
      // It does not change the image or claim to decode the full file.
      const imageDimensions = ["jpeg","png","webp"].includes(signature)
        ? readImageDimensions(bytes, signature as "jpeg"|"png"|"webp") : null;
      if (platform === "instagram" && signature === "jpeg" && imageDimensions) {
        const assessment = assessInstagramImage(imageDimensions);
        if (!assessment.valid) return {
          ...result(index,"blocked",assessment.code,assessment.message,signature,size),
          width:imageDimensions.width,height:imageDimensions.height,
        };
      }
      if (size !== null && size > platformMaxBytes(platform, isVideo)) {
        return result(index,"blocked","MEDIA_TOO_LARGE",
          "The media exceeds BrandMind's safe "+platform+" adapter size limit.",signature,size);
      }
      if (size === null) return result(index,"unverified","MEDIA_SIZE_UNVERIFIED",
        "File format was verified, but storage did not report the total file size.",signature,null);
      if (platform === "instagram" && signature === "jpeg" && !imageDimensions) {
        return result(index,"unverified","INSTAGRAM_DIMENSIONS_UNVERIFIED",
          "JPEG format is valid, but its image dimensions were not visible in the bounded header. Inspect its aspect ratio manually before publishing.",signature,size);
      }
      return {
        ...result(index,"ready","MEDIA_READY",
          imageDimensions
            ? "Public file verified by signature, declared size and dimensions."
            : "Public file verified by signature, format and declared byte size. Full decode not inspected.",
          signature,size),
        width:imageDimensions?.width??null,height:imageDimensions?.height??null,
      };
    } catch {
      return result(index,"unverified","MEDIA_PROBE_FAILED",
        "The storage inspection timed out or failed. No provider publishing was performed by this check.");
    }
  }));
  const ready=items.filter(x=>x.status==="ready").length;
  const blocked=items.filter(x=>x.status==="blocked").length;
  const unverified=items.filter(x=>x.status==="unverified").length;
  return {
    platform,
    status:blocked ? "blocked" : unverified ? "unverified" : "ready",
    ready,blocked,unverified,items,
  };
}
