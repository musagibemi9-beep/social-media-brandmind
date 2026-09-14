export type SocialPlatform = "facebook" | "instagram" | "linkedin" | "x" | "youtube" | "tiktok" | "bluesky";

export interface PageSignals {
  title: string;
  description: string;
  headings: string[];
  links: string[];
  text: string;
  metadata: Record<string, string>;
}

export interface SocialProfile {
  platform: SocialPlatform;
  url: string;
}

const PRIORITY_TERMS = [
  "about", "service", "product", "program", "project", "blog", "news", "faq",
  "contact", "team", "mission", "vision", "story", "organization", "organisation",
];

const SOCIAL_PATTERNS: Array<[SocialPlatform, RegExp]> = [
  ["facebook", /https?:\/\/(?:www\.)?facebook\.com\//i],
  ["instagram", /https?:\/\/(?:www\.)?instagram\.com\//i],
  ["linkedin", /https?:\/\/(?:[a-z]+\.)?linkedin\.com\/(?:company|in|school|show|organization)\//i],
  ["x", /https?:\/\/(?:www\.)?(?:x|twitter)\.com\//i],
  ["youtube", /https?:\/\/(?:www\.)?youtube\.com\//i],
  ["tiktok", /https?:\/\/(?:www\.)?tiktok\.com\//i],
  ["bluesky", /https?:\/\/(?:bsky\.app|bsky\.social)\//i],
];

function decodeEntities(value: string): string {
  return value
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">");
}

function cleanText(value: string): string {
  return decodeEntities(value.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ")).trim();
}

export function normalizeCrawlUrl(value: string): URL {
  const url = new URL(value.trim());
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error("Only HTTP(S) URLs are supported.");
  url.hash = "";
  url.username = "";
  url.password = "";
  return url;
}

export function isCrawlableUrl(url: URL, root: URL): boolean {
  if (url.protocol !== "http:" && url.protocol !== "https:") return false;
  if (url.hostname.toLowerCase() !== root.hostname.toLowerCase()) return false;
  const path = url.pathname.toLowerCase();
  if (/\.(pdf|docx?|xlsx?|pptx?|zip|rar|7z|jpg|jpeg|png|gif|webp|svg|mp4|mov|mp3|wav|css|js|xml|json)$/i.test(path)) return false;
  return true;
}

export function prioritizeUrl(url: URL): number {
  const path = url.pathname.toLowerCase();
  let score = 0;
  for (const term of PRIORITY_TERMS) if (path.includes(term)) score += 10;
  if (path === "/" || path === "") score += 50;
  if (path.split("/").filter(Boolean).length <= 2) score += 5;
  return score;
}

function extractAttributeTags(html: string, tag: string, attribute: string): string[] {
  const pattern = new RegExp(`<${tag}\\b[^>]*\\b${attribute}=["']([^"']+)["'][^>]*>`, "gi");
  return [...html.matchAll(pattern)].map((m) => decodeEntities(m[1])).filter(Boolean);
}

export function extractPageSignals(html: string, pageUrl: string): PageSignals {
  const title = cleanText(html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "");
  const description = cleanText(html.match(/<meta\b[^>]*(?:name|property)=["'](?:description|og:description)["'][^>]*content=["']([\s\S]*?)["'][^>]*>/i)?.[1] ?? "");
  const headings = [...html.matchAll(/<h[1-3]\b[^>]*>([\s\S]*?)<\/h[1-3]>/gi)]
    .map((m) => cleanText(m[1])).filter((x) => x.length > 0).slice(0, 50);
  const hrefs = extractAttributeTags(html, "a", "href");
  const links = hrefs.map((href) => {
    try { return new URL(href, pageUrl).toString(); } catch { return ""; }
  }).filter(Boolean);
  const metadata: Record<string, string> = {};
  for (const match of html.matchAll(/<meta\b[^>]*(?:name|property)=["']([^"']+)["'][^>]*content=["']([\s\S]*?)["'][^>]*>/gi)) {
    const key = match[1].toLowerCase();
    if (["description", "og:title", "og:description", "og:site_name", "twitter:title", "twitter:description"].includes(key)) metadata[key] = cleanText(match[2]);
  }
  const body = html.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i)?.[1] ?? html;
  const text = cleanText(body).slice(0, 12000);
  return { title, description, headings, links, text, metadata };
}

export function extractSocialProfiles(urls: string[]): SocialProfile[] {
  const found = new Map<SocialPlatform, string>();
  for (const raw of urls) {
    let url: URL;
    try { url = new URL(raw); } catch { continue; }
    url.hash = "";
    for (const [platform, pattern] of SOCIAL_PATTERNS) {
      if (pattern.test(url.toString())) { found.set(platform, url.toString()); break; }
    }
  }
  return [...found.entries()].map(([platform, url]) => ({ platform, url }));
}

export function extractRelatedNames(title: string, headings: string[], metadata: Record<string, string>): string[] {
  const candidates = [title, metadata["og:site_name"], metadata["og:title"], ...headings]
    .map((x) => x?.trim() ?? "")
    .filter((x) => x.length >= 3 && x.length <= 120);
  const counts = new Map<string, number>();
  for (const value of candidates) {
    const normalized = value.replace(/\s+/g, " ").trim();
    counts.set(normalized.toLowerCase(), (counts.get(normalized.toLowerCase()) ?? 0) + 1);
  }
  return [...counts.entries()].filter(([, count]) => count >= 2 || title.toLowerCase().includes(countsKeyFallback(count))).map(([key]) => {
    const original = candidates.find((x) => x.toLowerCase() === key);
    return original ?? key;
  }).slice(0, 15);
}

function countsKeyFallback(count: number): string {
  return count > 1 ? "brand" : "";
}
