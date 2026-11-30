import { createClient } from "@/lib/supabase/server";

export const KNOWLEDGE_SOURCE_TYPES = ["manual", "website", "document", "asset", "research"] as const;
export const KNOWLEDGE_REVIEW_STATES = ["approved", "pending", "rejected"] as const;

export type KnowledgeSourceType = (typeof KNOWLEDGE_SOURCE_TYPES)[number];
export type KnowledgeReviewStatus = (typeof KNOWLEDGE_REVIEW_STATES)[number];

export interface BrandKnowledgeInput {
  title: string;
  knowledgeType: string;
  content: string;
  sourceUrl: string;
  sourceType: KnowledgeSourceType;
  reviewStatus: KnowledgeReviewStatus;
}

function optionalText(value: string): string | null {
  const trimmed = value.trim();
  return trimmed || null;
}

export function validateBrandKnowledgeInput(input: BrandKnowledgeInput): BrandKnowledgeInput {
  const content = input.content.trim();
  if (!content) throw new Error("Knowledge content is required.");
  if (!KNOWLEDGE_SOURCE_TYPES.includes(input.sourceType)) throw new Error("Invalid knowledge source type.");
  if (!KNOWLEDGE_REVIEW_STATES.includes(input.reviewStatus)) throw new Error("Invalid knowledge review status.");

  const sourceUrl = optionalText(input.sourceUrl);
  if (sourceUrl) {
    try { new URL(sourceUrl); } catch { throw new Error("Source URL must be a valid URL."); }
  }

  return {
    title: input.title.trim(),
    knowledgeType: input.knowledgeType.trim() || "other",
    content,
    sourceUrl: sourceUrl ?? "",
    sourceType: input.sourceType,
    reviewStatus: input.reviewStatus,
  };
}

async function requireUser() {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data?.claims?.sub) throw new Error("Authentication required.");
  return supabase;
}

export async function listBrandKnowledge(brandId: string) {
  const supabase = await requireUser();
  const {data:brand,error:brandError}=await supabase.from("brands").select("id").eq("id",brandId).maybeSingle();
  if(brandError)throw new Error("Unable to load brand.");
  if(!brand)throw new Error("Brand not found.");
  const { data, error } = await supabase
    .from("brand_knowledge")
    .select("id, title, knowledge_type, content, source_url, source_type, review_status, metadata, created_at, updated_at")
    .eq("brand_id", brandId)
    .order("created_at", { ascending: false });
  if (error) throw new Error("Unable to load brand knowledge.");
  return data ?? [];
}

export async function createBrandKnowledge(brandId: string, input: BrandKnowledgeInput) {
  const supabase = await requireUser();
  const userId = (await supabase.auth.getClaims()).data?.claims?.sub;
  if (!userId) throw new Error("Authentication required.");
  const validated = validateBrandKnowledgeInput(input);
  const { data, error } = await supabase
    .from("brand_knowledge")
    .insert({
      brand_id: brandId,
      title: validated.title || null,
      knowledge_type: validated.knowledgeType,
      content: validated.content,
      source_url: validated.sourceUrl || null,
      source_type: validated.sourceType,
      review_status: validated.reviewStatus,
      approved: validated.reviewStatus === "approved",
      created_by: userId,
      metadata: {
        version: 1,
        updatedBy: userId,
        updatedAt: new Date().toISOString(),
      },
    })
    .select("id")
    .single();
  if (error) throw new Error("Unable to create brand knowledge.");
  return data;
}

export async function updateBrandKnowledge(
  brandId: string,
  knowledgeId: string,
  input: BrandKnowledgeInput,
) {
  const supabase = await requireUser();
  const userId = (await supabase.auth.getClaims()).data?.claims?.sub ?? null;
  const validated = validateBrandKnowledgeInput(input);
  const { data: existing } = await supabase
    .from("brand_knowledge")
    .select("metadata, content")
    .eq("id", knowledgeId)
    .eq("brand_id", brandId)
    .maybeSingle();
  const prevMeta =
    existing?.metadata && typeof existing.metadata === "object" && !Array.isArray(existing.metadata)
      ? (existing.metadata as Record<string, unknown>)
      : {};
  const currentVersion = typeof prevMeta.version === "number" ? prevMeta.version : 1;
  const { data, error } = await supabase
    .from("brand_knowledge")
    .update({
      title: validated.title || null,
      knowledge_type: validated.knowledgeType,
      content: validated.content,
      source_url: validated.sourceUrl || null,
      source_type: validated.sourceType,
      review_status: validated.reviewStatus,
      approved: validated.reviewStatus === "approved",
      metadata: {
        ...prevMeta,
        version: currentVersion + 1,
        updatedBy: userId,
        updatedAt: new Date().toISOString(),
        previousContentSnippet:
          typeof existing?.content === "string" ? existing.content.slice(0, 300) : null,
      },
    })
    .eq("id", knowledgeId)
    .eq("brand_id", brandId)
    .select("id")
    .maybeSingle();
  if (error || !data) throw new Error("Unable to update brand knowledge.");
  return data;
}

export async function deleteBrandKnowledge(brandId: string, knowledgeId: string) {
  const supabase = await requireUser();
  const { data, error } = await supabase
    .from("brand_knowledge")
    .delete()
    .eq("id", knowledgeId)
    .eq("brand_id", brandId)
    .select("id")
    .maybeSingle();
  if (error || !data) throw new Error("Unable to delete brand knowledge.");
  return data;
}

export async function setBrandKnowledgeReviewStatus(
  brandId: string,
  knowledgeId: string,
  reviewStatus: KnowledgeReviewStatus,
) {
  if (!KNOWLEDGE_REVIEW_STATES.includes(reviewStatus)) throw new Error("Invalid knowledge review status.");
  const supabase = await requireUser();
  const { data, error } = await supabase
    .from("brand_knowledge")
    .update({ review_status: reviewStatus, approved: reviewStatus === "approved" })
    .eq("id", knowledgeId)
    .eq("brand_id", brandId)
    .select("id, review_status")
    .maybeSingle();
  if (error || !data) throw new Error("Unable to update knowledge review status.");
  return data;
}
