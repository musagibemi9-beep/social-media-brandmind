import { createClient } from "@/lib/supabase/server";
import type { BrandBrainAutoSetupResult } from "./brand-brain-auto-setup-types";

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

function cleanString(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function cleanStringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string").map((item) => item.trim()).filter(Boolean) : [];
}

function mapAnalysis(data: Record<string, unknown>): PendingBrandBrain {
  return {
    analysisId: String(data.id),
    brandId: String(data.brand_id),
    sourceMaterial: String(data.source_material ?? ""),
    result: assertRecord(data.result) as unknown as BrandBrainAutoSetupResult,
    status: data.status as PendingBrandBrain["status"],
    createdAt: String(data.created_at),
  };
}

async function requireBrandAccess(brandId: string) {
  const supabase = await createClient();
  const { data: claimsData, error: claimsError } = await supabase.auth.getClaims();
  if (claimsError || !claimsData?.claims?.sub) throw new Error("Authentication required.");
  const { data: brand, error } = await supabase.from("brands").select("id, workspace_id, status").eq("id", brandId).maybeSingle();
  if (error) throw new Error("Unable to load brand.");
  if (!brand || brand.status === "archived") throw new Error("Brand not found.");
  const { data: membership, error: membershipError } = await supabase.from("workspace_members").select("workspace_id").eq("workspace_id", brand.workspace_id).eq("user_id", claimsData.claims.sub).maybeSingle();
  if (membershipError || !membership) throw new Error("Brand access denied.");
  return { supabase, userId: String(claimsData.claims.sub) };
}

export async function saveBrandBrainAnalysis(brandId: string, sourceMaterial: string, result: BrandBrainAutoSetupResult): Promise<PendingBrandBrain> {
  const { supabase, userId } = await requireBrandAccess(brandId);
  const { data, error } = await supabase.from("brand_brain_analysis_runs").insert({ brand_id: brandId, source_material: sourceMaterial.slice(0, 30000), result, created_by: userId }).select("id, brand_id, source_material, result, status, created_at").single();
  if (error || !data) throw new Error("Unable to save Brand Brain analysis.");
  return mapAnalysis(data);
}

export async function getBrandBrainAnalysis(brandId: string, analysisId: string): Promise<PendingBrandBrain> {
  const { supabase } = await requireBrandAccess(brandId);
  const { data, error } = await supabase.from("brand_brain_analysis_runs").select("id, brand_id, source_material, result, status, created_at").eq("id", analysisId).eq("brand_id", brandId).maybeSingle();
  if (error || !data) throw new Error("Brand Brain analysis not found.");
  return mapAnalysis(data);
}

export async function getLatestBrandBrainAnalysis(brandId: string): Promise<PendingBrandBrain | null> {
  const { supabase } = await requireBrandAccess(brandId);
  const { data, error } = await supabase.from("brand_brain_analysis_runs").select("id, brand_id, source_material, result, status, created_at").eq("brand_id", brandId).eq("status", "pending").order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (error) throw new Error("Unable to load pending Brand Brain analysis.");
  return data ? mapAnalysis(data) : null;
}

function normalizeReviewedResult(input: { profile: Record<string, unknown>; identity: Record<string, unknown>; knowledge: Array<{ title: string; knowledgeType: string; content: string }> }): BrandBrainAutoSetupResult {
  const profile: Record<string, unknown> = {};
  for (const key of ["mission", "vision", "audience", "positioning", "toneOfVoice"]) profile[key] = cleanString(input.profile[key]);
  for (const key of ["values", "contentPillars", "preferredVocabulary", "prohibitedVocabulary"]) profile[key] = cleanStringArray(input.profile[key]);
  const identity: Record<string, unknown> = {};
  for (const key of ["primaryColor", "secondaryColor", "accentColor", "backgroundColor", "textColor", "headingFont", "bodyFont", "visualStyle", "imageryRules", "logoRules"]) identity[key] = cleanString(input.identity[key]);
  const knowledge = input.knowledge.filter((item) => cleanString(item.title) && cleanString(item.content)).map((item) => ({ title: cleanString(item.title) as string, knowledgeType: cleanString(item.knowledgeType) ?? "other", content: cleanString(item.content) as string }));
  return { profile, identity, knowledge };
}

export async function reviewBrandBrainAnalysis(brandId: string, analysisId: string, input: { profile: Record<string, unknown>; identity: Record<string, unknown>; knowledge: Array<{ title: string; knowledgeType: string; content: string }> }): Promise<void> {
  const { supabase, userId } = await requireBrandAccess(brandId);
  const normalized = normalizeReviewedResult(input);
  const { error: runError } = await supabase.from("brand_brain_analysis_runs").update({ result: normalized, status: "reviewed", reviewed_at: new Date().toISOString() }).eq("id", analysisId).eq("brand_id", brandId);
  if (runError) throw new Error("Unable to save Brand Brain review.");

  const { data: currentBrand, error: brandError } = await supabase.from("brands").select("mission, vision, audience, positioning, tone_of_voice, values, content_pillars, preferred_vocabulary, prohibited_vocabulary").eq("id", brandId).maybeSingle();
  if (brandError || !currentBrand) throw new Error("Unable to load current Brand Brain profile.");
  const profile = normalized.profile;
  const { error: updateBrandError } = await supabase.from("brands").update({
    mission: typeof profile.mission === "string" ? profile.mission : currentBrand.mission,
    vision: typeof profile.vision === "string" ? profile.vision : currentBrand.vision,
    audience: typeof profile.audience === "string" ? profile.audience : currentBrand.audience,
    positioning: typeof profile.positioning === "string" ? profile.positioning : currentBrand.positioning,
    tone_of_voice: typeof profile.toneOfVoice === "string" ? profile.toneOfVoice : currentBrand.tone_of_voice,
    values: Array.isArray(profile.values) ? profile.values : currentBrand.values,
    content_pillars: Array.isArray(profile.contentPillars) ? profile.contentPillars : currentBrand.content_pillars,
    preferred_vocabulary: Array.isArray(profile.preferredVocabulary) ? profile.preferredVocabulary : currentBrand.preferred_vocabulary,
    prohibited_vocabulary: Array.isArray(profile.prohibitedVocabulary) ? profile.prohibitedVocabulary : currentBrand.prohibited_vocabulary,
    profile_review_status: "approved",
  }).eq("id", brandId);
  if (updateBrandError) throw new Error("Unable to approve Brand Brain profile.");

  const identity = normalized.identity;
  const { error: identityError } = await supabase.from("brand_identity").upsert({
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
    review_status: "approved",
  }, { onConflict: "brand_id" });
  if (identityError) throw new Error("Unable to approve Brand Brain identity.");

  if (normalized.knowledge.length) {
    const rows = normalized.knowledge.map((item) => ({ brand_id: brandId, title: item.title, knowledge_type: item.knowledgeType, content: item.content, source_type: "website", metadata: { analysisId }, approved: true, review_status: "approved", created_by: userId }));
    const { error: knowledgeError } = await supabase.from("brand_knowledge").insert(rows);
    if (knowledgeError) throw new Error("Unable to approve Brand Brain knowledge.");
  }
}
