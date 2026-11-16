/** Pure, constrained payload validator for external integrations. */
export type DraftInput = {
  brandId: string;
  title: string;
  caption: string;
  hashtags: string[];
  objective: string | null;
  mediaUrls: string[];
  sourceUrl: string | null;
};
export function parseDraftInput(body: unknown): { ok: true; value: DraftInput } | { ok: false; error: string } {
  if (!body || typeof body !== "object" || Array.isArray(body)) return { ok: false, error: "Expected a JSON object." };
  const b = body as Record<string, unknown>;
  if (typeof b.brandId !== "string" || !/^[a-f0-9-]{36}$/i.test(b.brandId)) return { ok: false, error: "A valid brandId is required." };
  if (typeof b.title !== "string" || !b.title.trim() || b.title.length > 240) return { ok: false, error: "title is required and must not exceed 240 characters." };
  if (typeof b.caption !== "string" || !b.caption.trim() || b.caption.length > 10000) return { ok: false, error: "caption is required and must not exceed 10000 characters." };
  if (b.hashtags !== undefined && (!Array.isArray(b.hashtags) || b.hashtags.length > 30 || b.hashtags.some(v => typeof v !== "string" || v.length > 80))) {
    return { ok: false, error: "hashtags must be an array of up to 30 short strings." };
  }
  if (b.mediaUrls !== undefined && (!Array.isArray(b.mediaUrls) || b.mediaUrls.length > 8 || b.mediaUrls.some(v => typeof v !== "string" || v.length > 2048 || !/^https:\/\//i.test(v)))) {
    return { ok: false, error: "mediaUrls may contain up to 8 HTTPS URLs." };
  }
  if (b.sourceUrl !== undefined && b.sourceUrl !== null && (typeof b.sourceUrl !== "string" || b.sourceUrl.length > 2048 || !/^https:\/\//i.test(b.sourceUrl))) {
    return { ok: false, error: "sourceUrl must be a valid HTTPS URL or null." };
  }
  if (b.objective !== undefined && b.objective !== null && (typeof b.objective !== "string" || b.objective.length > 300)) {
    return { ok: false, error: "objective must be a short string or null." };
  }
  return { ok: true, value: {
    brandId: b.brandId,
    title: b.title.trim(),
    caption: b.caption.trim(),
    hashtags: b.hashtags as string[] | undefined ?? [],
    objective: typeof b.objective === "string" ? b.objective.trim() : null,
    mediaUrls: b.mediaUrls as string[] | undefined ?? [],
    sourceUrl: typeof b.sourceUrl === "string" ? b.sourceUrl : null,
  } };
}
