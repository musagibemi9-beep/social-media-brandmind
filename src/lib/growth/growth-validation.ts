export type LinkPageEntry = {
  label: string;
  url: string;
  note?: string;
};

export type BestTimeRow = {
  brand_id: string;
  platform: string;
  dow: number;
  hour: number;
  published_posts: number;
};

const RESERVED_SLUGS = new Set([
  "api",
  "dashboard",
  "login",
  "signup",
  "admin",
  "support",
  "privacy",
  "terms",
  "auth",
  "oauth",
  "_next",
]);

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;
const WEEKDAYS_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

export function normalizeGrowthSlug(raw: string | null | undefined): string | null {
  if (typeof raw !== "string") return null;
  const slug = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-{2,}/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
  if (slug.length < 2 || RESERVED_SLUGS.has(slug)) return null;
  return slug;
}

export function sanitizeSafePublicHref(raw: string | null | undefined): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 1000) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    if (parsed.username || parsed.password) return null;
    return parsed.href;
  } catch {
    return null;
  }
}

export function normalizeHexColor(raw: unknown, fallback = "#6500D4"): string {
  if (typeof raw !== "string") return fallback;
  const trimmed = raw.trim();
  return /^#[0-9a-f]{6}$/i.test(trimmed) ? trimmed : fallback;
}

export function parseLinkPageItems(raw: unknown): LinkPageEntry[] {
  if (!Array.isArray(raw)) return [];
  const items: LinkPageEntry[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) continue;
    const record = entry as Record<string, unknown>;
    const label = typeof record.label === "string" ? record.label.trim().slice(0, 80) : "";
    const url = sanitizeSafePublicHref(typeof record.url === "string" ? record.url : null);
    const note = typeof record.note === "string" ? record.note.trim().slice(0, 120) : undefined;
    if (!label || !url) continue;
    items.push(note ? { label, url, note } : { label, url });
    if (items.length >= 20) break;
  }
  return items;
}

export function formatBestTimeLabel(dow: number, hour: number): string {
  const day = WEEKDAYS[dow] ?? "Day";
  const hh = String(Math.max(0, Math.min(23, Math.trunc(hour)))).padStart(2, "0");
  return `${day} · ${hh}:00 UTC`;
}

export function shortWeekday(dow: number): string {
  return WEEKDAYS_SHORT[dow] ?? "Day";
}

export function topBestTimeSlots(rows: readonly BestTimeRow[], limit = 5) {
  return [...rows]
    .filter((r) => Number.isInteger(r.dow) && r.dow >= 0 && r.dow <= 6 && Number.isInteger(r.hour) && r.hour >= 0 && r.hour <= 23 && r.published_posts > 0)
    .sort((a, b) => b.published_posts - a.published_posts || a.dow - b.dow || a.hour - b.hour)
    .slice(0, limit)
    .map((r) => ({
      ...r,
      label: formatBestTimeLabel(r.dow, r.hour),
    }));
}

export function nextLocalDateTimeForUtcSlot(dow: number, hour: number, from = new Date()): string {
  const safeDow = Math.max(0, Math.min(6, Math.trunc(dow)));
  const safeHour = Math.max(0, Math.min(23, Math.trunc(hour)));
  const candidate = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate(), safeHour, 0, 0, 0));
  const diffDays = (safeDow - candidate.getUTCDay() + 7) % 7;
  candidate.setUTCDate(candidate.getUTCDate() + diffDays);
  if (candidate.getTime() <= from.getTime() + 15 * 60_000) {
    candidate.setUTCDate(candidate.getUTCDate() + 7);
  }
  const local = new Date(candidate.getTime() - candidate.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

const BOT_OR_CRAWLER_PATTERN =
  /\b(bot|crawl|crawler|spider|slurp|mediapartners|headlesschrome|playwright|puppeteer|curl|wget|python-requests|go-http-client|facebookexternalhit|whatsapp|telegrambot|slackbot|discordbot|linkedinbot|twitterbot|pinterestbot|applebot|bingpreview)\b/i;

export function shouldTrackPublicPageView(input: {
  userAgent?: string | null;
  purpose?: string | null;
  xPurpose?: string | null;
  nextRouterPrefetch?: string | null;
}): boolean {
  if (input.nextRouterPrefetch) return false;
  const purpose = (input.purpose ?? input.xPurpose ?? "").trim().toLowerCase();
  if (purpose.includes("prefetch") || purpose.includes("preview")) return false;
  const ua = (input.userAgent ?? "").trim();
  if (!ua || ua.length < 8) return false;
  if (BOT_OR_CRAWLER_PATTERN.test(ua)) return false;
  return true;
}

