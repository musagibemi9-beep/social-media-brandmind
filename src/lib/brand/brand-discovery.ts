export type SocialPlatform = string;

export interface PageSignals {
  title: string;
  description: string;
  headings: string[];
  links: string[];
  text: string;
  metadata: Record<string, string>;
}

export interface SocialProfile {
  platform: string;
  url: string;
}

const PRIORITY_TERMS = [
  "about", "service", "product", "program", "project", "blog", "news", "faq",
  "contact", "team", "mission", "vision", "story", "organization", "organisation",
];

const SOCIAL_HOSTS: Array<[string, RegExp]> = [
  ["Facebook", /(?:^|\.)facebook\.com$/i],
  ["Instagram", /(?:^|\.)instagram\.com$/i],
  ["LinkedIn", /(?:^|\.)linkedin\.com$/i],
  ["X", /(?:^|\.)x\.com$|(?:^|\.)twitter\.com$/i],
  ["YouTube", /(?:^|\.)youtube\.com$|(?:^|\.)youtu\.be$/i],
  ["TikTok", /(?:^|\.)tiktok\.com$/i],
  ["Bluesky", /(?:^|\.)bsky\.app$|(?:^|\.)bsky\.social$/i],
  ["Threads", /(?:^|\.)threads\.net$/i],
  ["Reddit", /(?:^|\.)reddit\.com$/i],
  ["Pinterest", /(?:^|\.)pinterest\.com$/i],
  ["Snapchat", /(?:^|\.)snapchat\.com$/i],
  ["Telegram", /(?:^|\.)t\.me$|(?:^|\.)telegram\.me$/i],
  ["WhatsApp", /(?:^|\.)wa\.me$|(?:^|\.)whatsapp\.com$/i],
  ["Vimeo", /(?:^|\.)vimeo\.com$/i],
  ["Medium", /(?:^|\.)medium\.com$/i],
  ["GitHub", /(?:^|\.)github\.com$/i],
  ["Discord", /(?:^|\.)discord\.com$|(?:^|\.)discord\.gg$/i],
  ["Mastodon", /(?:^|\.)mastodon\.[a-z.]+$/i],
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
    if (["description", "og:title", "og:description", "og:site_name", "og:image", "twitter:title", "twitter:description", "twitter:image"].includes(key)) {
      const value = cleanText(match[2]);
      try { metadata[key] = key.includes("image") ? new URL(value, pageUrl).toString() : value; } catch { metadata[key] = value; }
    }
  }
  const body = html.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i)?.[1] ?? html;
  const text = cleanText(body).slice(0, 12000);
  return { title, description, headings, links, text, metadata };
}

export function extractSocialProfiles(urls: string[]): SocialProfile[] {
  const found = new Map<string, string>();
  for (const raw of urls) {
    let url: URL;
    try { url = new URL(raw); } catch { continue; }
    url.hash = "";
    const match = SOCIAL_HOSTS.find(([, pattern]) => pattern.test(url.hostname));
    if (match) found.set(match[0], url.toString());
  }
  return [...found.entries()].map(([platform, url]) => ({ platform, url }));
}

export function extractRelatedNames(title: string, headings: string[], metadata: Record<string, string>): string[] {
  const candidates = [title, metadata["og:site_name"], metadata["og:title"], ...headings]
    .map((x) => x?.replace(/\s+/g, " ").trim() ?? "")
    .filter((x) => x.length >= 3 && x.length <= 120);
  const seen = new Set<string>();
  const results: string[] = [];
  for (const candidate of candidates) {
    const key = candidate.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    if (/^(home|about|contact|services?|products?|blog|news|faq|menu)$/i.test(candidate)) continue;
    results.push(candidate);
  }
  return results.slice(0, 15);
}
