import { readBrief, type LayoutBrief } from "./layout-generator";

/** Provider-neutral, review-only design direction. No network, secrets, or publication. */
export type CreativeRequest = { brief: string; brand: string; palette: string[] };
export type CreativeReview = { score: number; issues: string[] };
export type CreativeProposal = { idea: LayoutBrief; review: CreativeReview; attempts: number; needsReview: boolean };
export type DraftProvider = (input: Readonly<CreativeRequest>, feedback: readonly string[]) => Promise<unknown>;

const isHex = (value: string) => /^#[0-9a-f]{6}$/i.test(value);
const rgb = (value: string) => [1, 3, 5].map(i => parseInt(value.slice(i, i + 2), 16) / 255);
function luminance(hex: string) {
  const p = rgb(hex).map(v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return 0.2126 * p[0] + 0.7152 * p[1] + 0.0722 * p[2];
}
function contrast(a: string, b: string) {
  const x = luminance(a), y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
export function normalizeCreativeRequest(input: CreativeRequest): CreativeRequest {
  const brief = input.brief.trim().slice(0, 1600);
  if (!brief) throw Error("Enter a creative brief.");
  return { brief, brand: input.brand.trim().slice(0, 120), palette: [...new Set(input.palette.filter(isHex).map(c => c.toLowerCase()))].slice(0, 12) };
}
export function reviewCreativeIdea(idea: LayoutBrief, palette: readonly string[]): CreativeReview {
  const issues: string[] = [];
  let score = 100;
  if (contrast(idea.ink, idea.background) < 4.5) { issues.push("Increase headline/background contrast to at least 4.5:1."); score -= 30; }
  const approved = palette.filter(isHex).map(c => c.toLowerCase());
  if (approved.length && !approved.includes(idea.accent.toLowerCase())) { issues.push("Use an approved brand accent color."); score -= 25; }
  if (idea.headline.length > 48) { issues.push("Shorten the headline for readability."); score -= 15; }
  if (idea.supporting.length > 85) { issues.push("Reduce supporting copy."); score -= 10; }
  return { score, issues };
}
/** One initial proposal and at most one correction; provider must be authorized separately. */
export async function proposeCreative(input: CreativeRequest, provider: DraftProvider): Promise<CreativeProposal> {
  const request = normalizeCreativeRequest(input);
  let feedback: string[] = [];
  for (let attempt = 1; attempt <= 2; attempt++) {
    const idea = readBrief(await provider(request, feedback));
    const review = reviewCreativeIdea(idea, request.palette);
    if (review.issues.length === 0 || attempt === 2) {
      return { idea, review, attempts: attempt, needsReview: true };
    }
    feedback = review.issues;
  }
  throw Error("No design proposal returned.");
}
