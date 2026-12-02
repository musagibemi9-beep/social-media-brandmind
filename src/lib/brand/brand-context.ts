import { createClient } from "@/lib/supabase/server";

export interface BrandContext {
  workspaceId: string;
  brand: {
    id: string;
    name: string;
    websiteUrl: string | null;
    mission: string | null;
    vision: string | null;
    audience: string | null;
    positioning: string | null;
    toneOfVoice: string | null;
    values: string[];
    contentPillars: string[];
    preferredVocabulary: string[];
    prohibitedVocabulary: string[];
  };
  identity: {
    logoUrl: string | null;
    primaryColor: string | null;
    secondaryColor: string | null;
    accentColor: string | null;
    backgroundColor: string | null;
    textColor: string | null;
    headingFont: string | null;
    bodyFont: string | null;
    visualStyle: string | null;
    imageryRules: string | null;
    logoRules: string | null;
  } | null;
  knowledge: Array<{
    id: string;
    title: string | null;
    knowledgeType: string;
    content: string;
    sourceUrl: string | null;
    sourceType: string;
    reviewStatus: "approved";
  }>;
  learningProfile?: {
    eventCounts: Record<string, number>;
    feedbackCategoryCounts: Record<string, number>;
    platformCounts: Record<string, number>;
    lastEventAt: string | null;
  } | null;
  recentFeedback?: Array<{
    text: string;
    platform: string | null;
    objective: string | null;
    format: string | null;
    createdAt: string;
  }>;
}

export async function buildBrandContext(brandId: string): Promise<BrandContext> {
  const supabase = await createClient();
  const { data: claimsData, error: claimsError } = await supabase.auth.getClaims();
  if (claimsError || !claimsData?.claims?.sub) throw new Error("Authentication required.");

  const { data: brand, error: brandError } = await supabase
    .from("brands")
    .select("id, workspace_id, status, name, website_url, mission, vision, audience, positioning, tone_of_voice, values, content_pillars, preferred_vocabulary, prohibited_vocabulary")
    .eq("id", brandId)
    .maybeSingle();
  if (brandError) throw new Error("Unable to load brand context.");
  if (!brand || brand.status === "archived") throw new Error("Brand not found.");

  const { data: identity, error: identityError } = await supabase
    .from("brand_identity")
    .select("logo_url, primary_color, secondary_color, accent_color, background_color, text_color, heading_font, body_font, visual_style, imagery_rules, logo_rules")
    .eq("brand_id", brandId)
    .maybeSingle();
  if (identityError) throw new Error("Unable to load brand context.");

  const { data: knowledge, error: knowledgeError } = await supabase
    .from("brand_knowledge")
    .select("id, title, knowledge_type, content, source_url, source_type, review_status")
    .eq("brand_id", brandId)
    .eq("review_status", "approved")
    .order("created_at", { ascending: true })
    .order("id", { ascending: true });
  if (knowledgeError) throw new Error("Unable to load brand context.");

  // Learning data is an optional enhancement. If the migration or worker is not ready,
  // generation continues using the existing approved Brand Brain context.
  const { data: learningProfile } = await supabase
    .from("brandmind_learning_profiles")
    .select("event_counts, feedback_category_counts, platform_counts, last_event_at")
    .eq("brand_id", brandId)
    .maybeSingle();

  // Recent explicit feedback guides style only; it is never promoted to approved brand knowledge.
  const { data: feedbackEvents } = await supabase
    .from("brandmind_learning_events")
    .select("feedback_text, metadata, created_at")
    .eq("brand_id", brandId)
    .eq("event_type", "feedback")
    .not("feedback_text", "is", null)
    .order("created_at", { ascending: false })
    .limit(8);

  const recentFeedback = (feedbackEvents ?? [])
    .filter((event) => typeof event.feedback_text === "string" && event.feedback_text.trim().length > 0)
    .map((event) => {
      const metadata = event.metadata && typeof event.metadata === "object" && !Array.isArray(event.metadata)
        ? event.metadata as Record<string, unknown>
        : {};
      return {
        text: event.feedback_text.trim().slice(0, 2000),
        platform: typeof metadata.platform === "string" ? metadata.platform.slice(0, 120) : null,
        objective: typeof metadata.objective === "string" ? metadata.objective.slice(0, 120) : null,
        format: typeof metadata.format === "string" ? metadata.format.slice(0, 120) : null,
        createdAt: event.created_at,
      };
    });

  const normalizeCounts = (value: unknown): Record<string, number> => {
    if (!value || typeof value !== "object" || Array.isArray(value)) return {};
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .filter((entry): entry is [string, number] => typeof entry[1] === "number" && Number.isFinite(entry[1])),
    );
  };

  return {
    workspaceId: brand.workspace_id,
    brand: {
      id: brand.id,
      name: brand.name,
      websiteUrl: brand.website_url,
      mission: brand.mission,
      vision: brand.vision,
      audience: brand.audience,
      positioning: brand.positioning,
      toneOfVoice: brand.tone_of_voice,
      values: brand.values ?? [],
      contentPillars: brand.content_pillars ?? [],
      preferredVocabulary: brand.preferred_vocabulary ?? [],
      prohibitedVocabulary: brand.prohibited_vocabulary ?? [],
    },
    identity: identity ? {
      logoUrl: identity.logo_url,
      primaryColor: identity.primary_color,
      secondaryColor: identity.secondary_color,
      accentColor: identity.accent_color,
      backgroundColor: identity.background_color,
      textColor: identity.text_color,
      headingFont: identity.heading_font,
      bodyFont: identity.body_font,
      visualStyle: identity.visual_style,
      imageryRules: identity.imagery_rules,
      logoRules: identity.logo_rules,
    } : null,
    knowledge: (knowledge ?? []).map((item) => ({
      id: item.id,
      title: item.title,
      knowledgeType: item.knowledge_type,
      content: item.content,
      sourceUrl: item.source_url,
      sourceType: item.source_type,
      reviewStatus: "approved" as const,
    })),
    learningProfile: learningProfile ? {
      eventCounts: normalizeCounts(learningProfile.event_counts),
      feedbackCategoryCounts: normalizeCounts(learningProfile.feedback_category_counts),
      platformCounts: normalizeCounts(learningProfile.platform_counts),
      lastEventAt: learningProfile.last_event_at,
    } : null,
    recentFeedback,
  };
}
