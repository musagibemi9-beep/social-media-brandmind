import { createClient } from "@/lib/supabase/server";

export interface BrandProfileInput {
  websiteUrl?: string;
  mission: string;
  vision: string;
  audience: string;
  positioning: string;
  toneOfVoice: string;
  values: string;
  contentPillars: string;
  preferredVocabulary: string;
  prohibitedVocabulary: string;
}

export interface ValidatedBrandProfileInput {
  mission: string | null;
  vision: string | null;
  audience: string | null;
  positioning: string | null;
  toneOfVoice: string | null;
  values: string[];
  contentPillars: string[];
  preferredVocabulary: string[];
  prohibitedVocabulary: string[];
}

function optionalText(value: string): string | null {
  const trimmed = value.trim();
  return trimmed || null;
}

function list(value: string): string[] {
  return value.split(",").map((item) => item.trim()).filter(Boolean);
}

export function validateBrandProfileInput(input: BrandProfileInput): ValidatedBrandProfileInput {
  return {
    mission: optionalText(input.mission),
    vision: optionalText(input.vision),
    audience: optionalText(input.audience),
    positioning: optionalText(input.positioning),
    toneOfVoice: optionalText(input.toneOfVoice),
    values: list(input.values),
    contentPillars: list(input.contentPillars),
    preferredVocabulary: list(input.preferredVocabulary),
    prohibitedVocabulary: list(input.prohibitedVocabulary),
  };
}

async function requireUser() {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data?.claims?.sub) throw new Error("Authentication required.");
  return supabase;
}

export async function getBrandProfile(brandId: string) {
  const supabase = await requireUser();
  const { data, error } = await supabase
    .from("brands")
    .select("id, name, website_url, mission, vision, audience, positioning, tone_of_voice, values, content_pillars, preferred_vocabulary, prohibited_vocabulary")
    .eq("id", brandId)
    .maybeSingle();
  if (error) throw new Error("Unable to load brand profile.");
  if (!data) throw new Error("Brand not found.");
  return {
    ...data,
    values: data.values ?? [],
    content_pillars: data.content_pillars ?? [],
    preferred_vocabulary: data.preferred_vocabulary ?? [],
    prohibited_vocabulary: data.prohibited_vocabulary ?? [],
  };
}

export async function updateBrandProfile(brandId: string, input: BrandProfileInput) {
  const supabase = await requireUser();
  const validated = validateBrandProfileInput(input);
  const websiteUrl = input.websiteUrl?.trim();
  if (websiteUrl) {
    const parsed = new URL(websiteUrl);
    if (parsed.protocol !== "https:" || !parsed.hostname.includes(".") || parsed.username || parsed.password || parsed.port) throw new Error("Enter a public HTTPS website URL.");
    if (/(^|\\.)(localhost|local|internal|test)$/.test(parsed.hostname) || /^([0-9.]+|\\[.*\\])$/.test(parsed.hostname)) throw new Error("Use a public website, not an internal address.");
  }
  const { data, error } = await supabase
    .from("brands")
    .update({
      ...(input.websiteUrl !== undefined ? { website_url: websiteUrl || null } : {}),
      mission: validated.mission,
      vision: validated.vision,
      audience: validated.audience,
      positioning: validated.positioning,
      tone_of_voice: validated.toneOfVoice,
      values: validated.values,
      content_pillars: validated.contentPillars,
      preferred_vocabulary: validated.preferredVocabulary,
      prohibited_vocabulary: validated.prohibitedVocabulary,
    })
    .eq("id", brandId)
    .select("id")
    .maybeSingle();
  if (error || !data) throw new Error("Unable to save brand profile.");
  return data;
}
