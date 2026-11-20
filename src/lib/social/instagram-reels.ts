/**
 * Instagram Reels pilot: deterministic validation only.
 * Actual provider upload stays behind INSTAGRAM_REELS_PUBLISHING_ENABLED.
 */
export const INSTAGRAM_REELS_MAX_BYTES = 64 * 1024 * 1024;

export function isInstagramReelUrl(raw: string): boolean {
  try {
    const url = new URL(raw);
    return url.protocol === "https:" &&
      url.username === "" && url.password === "" &&
      /\.mp4$/i.test(url.pathname);
  } catch { return false; }
}

export function validateInstagramReelSelection(media: readonly string[], enabled: boolean):
  {valid:true} | {valid:false;code:string;message:string} {
  const videos=media.filter(isInstagramReelUrl);
  if (!videos.length) return {valid:false,code:"INSTAGRAM_REEL_MP4_REQUIRED",
    message:"Instagram Reels require one MP4 video uploaded to BrandMind."};
  if (media.length !== 1 || videos.length !== 1) return {
    valid:false,code:"INSTAGRAM_REEL_SINGLE_VIDEO",
    message:"Choose exactly one MP4 video for an Instagram Reel; do not mix images and video."
  };
  if (!enabled) return {
    valid:false,code:"INSTAGRAM_REELS_NOT_CERTIFIED",
    message:"Instagram Reels are under test. Video publishing has not been enabled for this BrandMind deployment."
  };
  return {valid:true};
}

export function buildInstagramReelParams(token:string, videoUrl:string, caption:string): URLSearchParams {
  return new URLSearchParams({
    media_type:"REELS",video_url:videoUrl,caption,access_token:token,
    share_to_feed:"true",
  });
}
