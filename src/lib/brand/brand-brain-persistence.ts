import { createClient } from "@/lib/supabase/server";
import type { BrandBrainAutoSetupResult } from "./brand-brain-auto-setup-types";

export type ReviewStatus = "approved" | "pending" | "rejected";
export type ReviewRecordType = "profile" | "identity" | "knowledge";

export interface PendingBrandBrain {
  analysisId: string;
  brandId: string;
  sourceMaterial: string;
  result: BrandBrainAutoSetupResult;
  status: "pending" | "reviewed" | "discarded";
  createdAt: string;
}

function assertRecord(value: unknown): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) throw new Error("Invalid Brand Brain payload.");
  return value as Record<string, unknown>;
}

async function requireBrandAccess(brandId: string) {
  const supabase = await createClient();
  const { data: claimsData, error: claimsError } = await supabase.auth.getClaims();
  if (claimsError || !claimsData?.claims?.sub) throw new Error("Authentication required.");

  const { data: brand, error } = await supabase.from("brands").select("id, workspace_id").eq("id", brandId).maybeSingle();
  if (error) throw new Error("Unable to load brand.");
  if (!brand) throw new Error("Brand not found.");

  const { data: membership, error: membershipError } = await supabase
    .from("workspace_members")
    .select("workspace_id")
    .eq("workspace_id", brand.workspace_id)
    .eq("user_id", claimsData.claims.sub)
    .maybeSingle();
  if (membershipError || !membership) throw new Error("Brand access denied.");

  return { supabase, userId: String(claimsData.claims.sub) };
}

export async function saveBrandBrainAnalysis(
  brandId: string,
  sourceMaterial: string,
  result: BrandBrainAutoSetupResult,
): Promise<PendingBrandBrain> {
  const { supabase, userId } = await requireBrandAccess(brandId);
  const { data, error } = await supabase
    .from("brand_brain_analysis_runs")
    .insert({ brand_id: brandId, source_material: sourceMaterial.slice(0, 30000), result, created_by: userId })
    .select("id, brand_id, source_material, result, status, created_at")
    .single();
  if (error || !data) throw new Error("Unable to save Brand Brain analysis.");
  return {
    analysisId: String(data.id),
    brandId: String(data.brand_id),
    sourceMaterial: String(data.source_material),
    result: assertRecord(data.result) as unknown as BrandBrainAutoSetupResult,
    status: data.status as PendingBrandBrain["status"],
    createdAt: String(data.created_at),
  };
}

export async function getBrandBrainAnalysis(brandId: string, analysisId: string): Promise<PendingBrandBrain> {
  const { supabase } = await requireBrandAccess(brandId);
  const { data, error } = await supabase
    .from("brand_brain_analysis_runs")
    .select("id, brand_id, source_material, result, status, created_at")
    .eq("id", analysisId)
    .eq("brand_id", brandId)
    .maybeSingle();
  if (error || !data) throw new Error("Brand Brain analysis not found.");
  return {
    analysisId: String(data.id),
    brandId: String(data.brand_id),
    sourceMaterial: String(data.source_material),
    result: assertRecord(data.result) as unknown as BrandBrainAutoSetupResult,
    status: data.status as PendingBrandBrain["status"],
    createdAt: String(data.created_at),
  };
}

export async function listBrandBrainAnalyses(brandId: string): Promise<PendingBrandBrain[]> {
  const { supabase } = await requireBrandAccess(brandId);
  const { data, error } = await supabase
    .from("brand_brain_analysis_runs")
    .select("id, brand_id, source_material, result, status, created_at")
    .eq("brand_id", brandId)
    .order("created_at", { ascending: false });
  if (error) throw new Error("Unable to load Brand Brain analyses.");
  return (data ?? []).map((row) => ({
    analysisId: String(row.id),
    brandId: String(row.brand_id),
    sourceMaterial: String(row.source_material),
    result: assertRecord(row.result) as unknown as BrandBrainAutoSetupResult,
    status: row.status as PendingBrandBrain["status"],
    createdAt: String(row.created_at),
  }));
}

export async function reviewBrandBrainAnalysis(
  brandId: string,
  analysisId: string,
  input: {
    profile: Record<string, unknown>;
    identity: Record<string, unknown>;
    knowledge: Array<{ title: string; knowledgeType: string; content: string }>;
  },
): Promise<void> {
  const { supabase, userId } = await requireBrandAccess(brandId);

  const { error: runError } = await supabase
    .from("brand_brain_analysis_runs")
    .update({ result: input, status: "reviewed", reviewed_at: new Date().toISOString() })
    .eq("id", analysisId)
    .eq("brand_id", brandId);
  if (runError) throw new Error("Unable to save Brand Brain review.");

  const { data: currentBrand, error: brandError } = await supabase
    .from("brands")
    .select("mission, vision, audience, positioning, tone_of_voice, values, content_pillars, preferred_vocabulary, prohibited_vocabulary")
    .eq("id", brandId)
    .maybeSingle();
  if (brandError || !currentBrand) throw new Error("Unable to load current Brand Brain profile.");

  const profile = input.profile;
  const nextBrand = {
    mission: typeof profile.mission === "string" ? profile.mission : currentBrand.mission,
    vision: typeof profile.vision === "string" ? profile.vision : currentBrand.vision,
    audience: typeof profile.audience === "string" ? profile.audience : currentBrand.audience,
    positioning: typeof profile.positioning === "string" ? profile.positioning : currentBrand.positioning,
    tone_of_voice: typeof profile.toneOfVoice === "string" ? profile.toneOfVoice : currentBrand.tone_of_voice,
    values: Array.isArray(profile.values) ? profile.values.filter((v): v is string => typeof v === "string") : currentBrand.values,
    content_pillars: Array.isArray(profile.contentPillars) ? profile.contentPillars.filter((v): v is string => typeof v === "string") : currentBrand.content_pillars,
    preferred_vocabulary: Array.isArray(profile.preferredVocabulary) ? profile.preferredVocabulary.filter((v): v is string => typeof v === "string") : currentBrand.preferred_vocabulary,
    prohibited_vocabulary: Array.isArray(profile.prohibitedVocabulary) ? profile.prohibitedVocabulary.filter((v): v is string => typeof v === "string") : currentBrand.prohibited_vocabulary,
    profile_review_status: "approved" as const,
  };
  const { error: updateBrandError } = await supabase.from("brands").update(nextBrand).eq("id", brandId);
  if (updateBrandError) throw new Error("Unable to approve Brand Brain profile.");

  const identity = input.identity;
  const identityUpdate = {
    brand_id: brandId,
    primary_color: typeof identity.primaryColor === "string" ? identity.primaryColor : null,
    secondary_color: typeof identity.secondaryColor === "string" ? identity.secondaryColor : null,
    accent_color: typeof identity.accentColor === "string" ? identity.accentColor : null,
    background_color: typeof identity.backgroundColor === "string" ? identity.backgroundColor : null,
    text_color: typeof identity.textColor === "string" ? identity.textColor : null,
    heading_font: typeof identity.headingFont === "string" ? identity.headingFont : null,
    body_font: typeof identity.bodyFont === "string" ? identity.bodyFont : null,
    visual_style: typeof identity.visualStyle === "string" ? identity.visualStyle : null,
    imagery_rules: typeof identity.imageryRules === "string" ? identity.imageryRules : null,
    logo_rules: typeof identity.logoRules === "string" ? identity.logoRules : null,
    review_status: "approved" as const,
  };
  const { error: identityError } = await supabase.from("brand_identity").upsert(identityUpdate, { onConflict: "brand_id" });
  if (identityError) throw new Error("Unable to approve Brand Brain identity.");

  const knowledgeRows = input.knowledge.filter((item) => item.title.trim() && item.content.trim()).map((item) => ({
    brand_id: brandId,
    title: item.title.trim(),
    knowledge_type: item.knowledgeType,
    content: item.content.trim(),
    source_type: "manual",
    metadata: { analysisId },
    approved: true,
    review_status: "approved",
    created_by: userId,
  }));
  if (knowledgeRows.length) {
    const { error: knowledgeError } = await supabase.from("brand_knowledge").insert(knowledgeRows);
    if (knowledgeError) throw new Error("Unable to approve Brand Brain knowledge.");
  }
}
