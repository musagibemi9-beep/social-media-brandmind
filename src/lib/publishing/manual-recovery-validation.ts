export type ManualPublishingResolution = "published" | "failed";

const PROVIDER_DOMAINS: Record<string, string[]> = {
  facebook: ["facebook.com", "www.facebook.com", "m.facebook.com"],
  instagram: ["instagram.com", "www.instagram.com"],
  linkedin: ["linkedin.com", "www.linkedin.com"],
  x: ["x.com", "www.x.com", "twitter.com", "www.twitter.com"],
  bluesky: ["bsky.app"],
  threads: ["threads.net", "www.threads.net", "threads.com", "www.threads.com"],
  tiktok: ["tiktok.com", "www.tiktok.com"],
  youtube: ["youtube.com", "www.youtube.com", "m.youtube.com", "youtu.be"],
  pinterest: ["pinterest.com", "www.pinterest.com", "pin.it"],
};

export function validateManualPublishingResolution(input: {
  platform: string;
  resolution: string;
  evidenceUrl?: string | null;
  explanation?: string | null;
  acknowledged?: boolean;
}): { valid: true; evidenceUrl: string | null; explanation: string } |
   { valid: false; error: string } {
  if (!input.acknowledged) {
    return { valid: false, error: "Confirm you checked the actual social platform before recording the outcome." };
  }
  if (input.resolution !== "published" && input.resolution !== "failed") {
    return { valid: false, error: "Choose published or not published." };
  }
  const explanation = (input.explanation ?? "").trim();
  if (explanation.length < 16 || explanation.length > 1500) {
    return { valid: false, error: "Describe what you checked (16 to 1500 characters)." };
  }
  const value = (input.evidenceUrl ?? "").trim();
  if (input.resolution === "failed") {
    if (value) return { valid: false, error: "Do not provide a post link when confirming it was not published." };
    return { valid: true, explanation, evidenceUrl: null };
  }
  if (!value || value.length > 2048) {
    return { valid: false, error: "Provide the direct link to the published post." };
  }
  let url: URL;
  try { url = new URL(value); }
  catch { return { valid: false, error: "Provide a valid HTTPS link to the post." }; }
  const allowed = PROVIDER_DOMAINS[input.platform] ?? [];
  if (url.protocol !== "https:" || url.username || url.password || url.port ||
      !allowed.includes(url.hostname.toLowerCase()) || !url.pathname || url.pathname === "/") {
    return { valid: false, error: "The evidence link must be a direct HTTPS post URL on the selected social platform." };
  }
  return { valid: true, explanation, evidenceUrl: value };
}
