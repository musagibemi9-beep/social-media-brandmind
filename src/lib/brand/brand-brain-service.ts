import { createClient } from "@/lib/supabase/server";

export interface BrandBrainCompleteness {
  profile: number;
  identity: number;
  overall: number;
}

export interface BrandBrainOverview {
  brand: {
    id: string;
    name: string;
    website_url: string | null;
    status: "draft" | "active" | "archived";
    mission: string | null;
    vision: string | null;
    audience: string | null;
    positioning: string | null;
    tone_of_voice: string | null;
    values: string[];
    content_pillars: string[];
    preferred_vocabulary: string[];
    prohibited_vocabulary: string[];
  };
  identity: {
    logo_url: string | null;
    primary_color: string | null;
    secondary_color: string | null;
    accent_color: string | null;
    background_color: string | null;
    text_color: string | null;
    heading_font: string | null;
    body_font: string | null;
    visual_style: string | null;
    imagery_rules: string | null;
    logo_rules: string | null;
  } | null;
  completeness: BrandBrainCompleteness;
}

function filled(value: unknown): boolean {
  if (typeof value === "string") return value.trim().length > 0;
  if (Array.isArray(value)) return value.length > 0;
  return value !== null && value !== undefined;
}

export function calculateBrandBrainCompleteness(
  brand: Pick<BrandBrainOverview["brand"], "mission" | "vision" | "audience" | "positioning" | "tone_of_voice" | "values" | "content_pillars" | "preferred_vocabulary" | "prohibited_vocabulary">,
  identity: BrandBrainOverview["identity"],
): BrandBrainCompleteness {
  const profileFields = [
    brand.mission,
    brand.vision,
    brand.audience,
    brand.positioning,
    brand.tone_of_voice,
    brand.values,
    brand.content_pillars,
    brand.preferred_vocabulary,
    brand.prohibited_vocabulary,
  ];
  const identityFields = identity
    ? [
        identity.logo_url,
        identity.primary_color,
        identity.secondary_color,
        identity.accent_color,
        identity.background_color,
        identity.text_color,
        identity.heading_font,
        identity.body_font,
        identity.visual_style,
        identity.imagery_rules,
        identity.logo_rules,
      ]
    : [];

  const profile = Math.round((profileFields.filter(filled).length / profileFields.length) * 100);
  const identityScore = identityFields.length
    ? Math.round((identityFields.filter(filled).length / identityFields.length) * 100)
    : 0;

  return {
    profile,
    identity: identityScore,
    overall: Math.round((profile + identityScore) / 2),
  };
}

export async function getBrandBrainOverview(brandId: string): Promise<BrandBrainOverview> {
  const supabase = await createClient();
  const { data: claimsData, error: claimsError } = await supabase.auth.getClaims();

  if (claimsError || !claimsData?.claims?.sub) {
    throw new Error("Authentication required.");
  }

  const { data: brand, error: brandError } = await supabase
    .from("brands")
    .select(
      "id, name, website_url, status, mission, vision, audience, positioning, tone_of_voice, values, content_pillars, preferred_vocabulary, prohibited_vocabulary",
    )
    .eq("id", brandId)
    .maybeSingle();

  if (brandError) throw new Error("Unable to load brand.");
  if (!brand) throw new Error("Brand not found.");

  const { data: identity, error: identityError } = await supabase
    .from("brand_identity")
    .select(
      "logo_url, primary_color, secondary_color, accent_color, background_color, text_color, heading_font, body_font, visual_style, imagery_rules, logo_rules",
    )
    .eq("brand_id", brandId)
    .maybeSingle();

  if (identityError) throw new Error("Unable to load brand identity.");

  return {
    brand: {
      ...brand,
      status: brand.status as BrandBrainOverview["brand"]["status"],
      values: brand.values ?? [],
      content_pillars: brand.content_pillars ?? [],
      preferred_vocabulary: brand.preferred_vocabulary ?? [],
      prohibited_vocabulary: brand.prohibited_vocabulary ?? [],
    },
    identity,
    completeness: calculateBrandBrainCompleteness(brand, identity),
  };
}
