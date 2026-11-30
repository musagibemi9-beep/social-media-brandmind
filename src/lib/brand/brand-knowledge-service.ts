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
  changeReason?: string;
}

export interface BrandKnowledgeVersion {
  id: string;
  knowledge_id: string;
  brand_id: string;
  version_no: number;
  previous_title: string | null;
  previous_content: string;
  previous_knowledge_type: string | null;
  previous_approved: boolean | null;
  change_reason: string | null;
  created_at: string;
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
    ...(typeof input.changeReason === "string" && input.changeReason.trim()
      ? { changeReason: input.changeReason.trim().slice(0, 300) }
      : {}),
  };
}

async function requireUser() {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data?.claims?.sub) throw new Error("Authentication required.");
  return { supabase, userId: String(data.claims.sub) };
}

export async function listBrandKnowledge(brandId: string) {
  const { supabase } = await requireUser();
  const { data: brand, error: brandError } = await supabase.from("brands").select("id").eq("id", brandId).maybeSingle();
  if (brandError) throw new Error("Unable to load brand.");
  if (!brand) throw new Error("Brand not found.");

  const { data, error } = await supabase
    .from("brand_knowledge")
    .select("id, title, knowledge_type, content, source_url, source_type, review_status, version_no, metadata, created_at, updated_at")
    .eq("brand_id", brandId)
    .is("deleted_at", null)
    .order("created_at", { ascending: false });
  if (error) throw new Error("Unable to load brand knowledge.");
  return data ?? [];
}

export async function listBrandKnowledgeVersionsForBrand(
  brandId: string,
): Promise<Map<string, BrandKnowledgeVersion[]>> {
  const { supabase } = await requireUser();
  const { data, error } = await supabase
    .from("brand_knowledge_versions")
    .select("id, knowledge_id, brand_id, version_no, previous_title, previous_content, previous_knowledge_type, previous_approved, change_reason, created_at")
    .eq("brand_id", brandId)
    .order("version_no", { ascending: false })
    .limit(200);
  const grouped = new Map<string, BrandKnowledgeVersion[]>();
  if (error || !Array.isArray(data)) return grouped;
  for (const row of data as BrandKnowledgeVersion[]) {
    const bucket = grouped.get(row.knowledge_id) ?? [];
    bucket.push(row);
    grouped.set(row.knowledge_id, bucket);
  }
  return grouped;
}

export async function createBrandKnowledge(brandId: string, input: BrandKnowledgeInput) {
  const { supabase, userId } = await requireUser();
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
      version_no: 1,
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
  const { supabase, userId } = await requireUser();
  const validated = validateBrandKnowledgeInput(input);
  const { data: existing } = await supabase
    .from("brand_knowledge")
    .select("id, title, knowledge_type, content, approved, version_no, metadata")
    .eq("id", knowledgeId)
    .eq("brand_id", brandId)
    .is("deleted_at", null)
    .maybeSingle();

  if (!existing) throw new Error("Knowledge record not found.");

  const prevMeta =
    existing.metadata && typeof existing.metadata === "object" && !Array.isArray(existing.metadata)
      ? (existing.metadata as Record<string, unknown>)
      : {};
  const currentVersion =
    typeof existing.version_no === "number"
      ? existing.version_no
      : typeof prevMeta.version === "number"
        ? prevMeta.version
        : 1;
  const nextVersion = currentVersion + 1;

  // Snapshot previous state into immutable brand_knowledge_versions before mutating.
  await supabase.from("brand_knowledge_versions").insert({
    knowledge_id: knowledgeId,
    brand_id: brandId,
    version_no: currentVersion,
    previous_title: existing.title ?? null,
    previous_content: String(existing.content ?? ""),
    previous_knowledge_type: existing.knowledge_type ?? "other",
    previous_approved: Boolean(existing.approved),
    changed_by: userId,
    change_reason: validated.changeReason || "Edited in Knowledge workspace",
  });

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
      version_no: nextVersion,
      metadata: {
        ...prevMeta,
        version: nextVersion,
        updatedBy: userId,
        updatedAt: new Date().toISOString(),
        changeReason: validated.changeReason || null,
        previousContentSnippet:
          typeof existing.content === "string" ? existing.content.slice(0, 300) : null,
      },
    })
    .eq("id", knowledgeId)
    .eq("brand_id", brandId)
    .select("id")
    .maybeSingle();

  if (error || !data) throw new Error("Unable to update brand knowledge.");
  return data;
}

export async function restoreBrandKnowledgeVersion(
  brandId: string,
  knowledgeId: string,
  versionId: string,
) {
  const { supabase, userId } = await requireUser();
  const [{ data: existing }, { data: targetVersion }] = await Promise.all([
    supabase
      .from("brand_knowledge")
      .select("id, title, knowledge_type, content, approved, version_no, metadata")
      .eq("id", knowledgeId)
      .eq("brand_id", brandId)
      .is("deleted_at", null)
      .maybeSingle(),
    supabase
      .from("brand_knowledge_versions")
      .select("*")
      .eq("id", versionId)
      .eq("knowledge_id", knowledgeId)
      .eq("brand_id", brandId)
      .maybeSingle(),
  ]);

  if (!existing || !targetVersion) throw new Error("Knowledge version not found.");

  const currentVersion = typeof existing.version_no === "number" ? existing.version_no : 1;
  const nextVersion = currentVersion + 1;

  await supabase.from("brand_knowledge_versions").insert({
    knowledge_id: knowledgeId,
    brand_id: brandId,
    version_no: currentVersion,
    previous_title: existing.title ?? null,
    previous_content: String(existing.content ?? ""),
    previous_knowledge_type: existing.knowledge_type ?? "other",
    previous_approved: Boolean(existing.approved),
    changed_by: userId,
    change_reason: `Snapshot prior to restoring v${targetVersion.version_no}`,
  });

  const restoredReview = targetVersion.previous_approved ? "approved" : "pending";
  const { data, error } = await supabase
    .from("brand_knowledge")
    .update({
      title: targetVersion.previous_title ?? null,
      knowledge_type: targetVersion.previous_knowledge_type || existing.knowledge_type,
      content: targetVersion.previous_content,
      approved: Boolean(targetVersion.previous_approved),
      review_status: restoredReview,
      version_no: nextVersion,
      metadata: {
        ...(existing.metadata && typeof existing.metadata === "object" && !Array.isArray(existing.metadata)
          ? existing.metadata
          : {}),
        version: nextVersion,
        restoredFromVersion: targetVersion.version_no,
        updatedBy: userId,
        updatedAt: new Date().toISOString(),
      },
    })
    .eq("id", knowledgeId)
    .eq("brand_id", brandId)
    .select("id")
    .maybeSingle();

  if (error || !data) throw new Error("Unable to restore knowledge version.");
  return data;
}

export async function deleteBrandKnowledge(brandId: string, knowledgeId: string) {
  const { supabase } = await requireUser();
  const { data, error } = await supabase
    .from("brand_knowledge")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", knowledgeId)
    .eq("brand_id", brandId)
    .is("deleted_at", null)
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
  const { supabase } = await requireUser();
  const { data, error } = await supabase
    .from("brand_knowledge")
    .update({ review_status: reviewStatus, approved: reviewStatus === "approved" })
    .eq("id", knowledgeId)
    .eq("brand_id", brandId)
    .is("deleted_at", null)
    .select("id, review_status")
    .maybeSingle();
  if (error || !data) throw new Error("Unable to update knowledge review status.");
  return data;
}
