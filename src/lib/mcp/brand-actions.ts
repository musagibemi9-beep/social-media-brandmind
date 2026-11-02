import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { loadMcpWorkspaceScope } from "@/lib/mcp/ai-actions";

async function brandAccess(userId: string, brandId: string) {
  const workspaces = await loadMcpWorkspaceScope(userId);
  for (const workspace of workspaces) {
    const brand = workspace.brands.find((item) => item.id === brandId);
    if (brand) return { workspace, brand };
  }
  throw new Error("Brand is not in the connected BrandMind workspace.");
}

const cleanText = (value: unknown, max: number) =>
  typeof value === "string" && value.trim() ? value.trim().slice(0, max) : null;

const cleanList = (value: unknown, maxItems = 30, maxItemLength = 120) =>
  Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
        .map((item) => item.trim())
        .filter(Boolean)
        .slice(0, maxItems)
        .map((item) => item.slice(0, maxItemLength))
    : [];

function color(value: unknown) {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value !== "string" || !/^#[0-9a-fA-F]{6}$/.test(value.trim())) {
    throw new Error("Brand colors must use six-digit hex values such as #005499.");
  }
  return value.trim().toUpperCase();
}

export async function updateMcpBrandProfile(userId: string, input: {
  brandId: string;
  websiteUrl?: string | null;
  mission?: string | null;
  vision?: string | null;
  audience?: string | null;
  positioning?: string | null;
  toneOfVoice?: string | null;
  values?: string[];
  contentPillars?: string[];
  preferredVocabulary?: string[];
  prohibitedVocabulary?: string[];
}) {
  await brandAccess(userId, input.brandId);
  const updates: Record<string, unknown> = {};

  if (input.websiteUrl !== undefined) {
    if (input.websiteUrl === null || input.websiteUrl.trim() === "") updates.website_url = null;
    else {
      const parsed = new URL(input.websiteUrl);
      if (!["http:", "https:"].includes(parsed.protocol)) throw new Error("websiteUrl must use HTTP or HTTPS.");
      updates.website_url = parsed.toString();
    }
  }
  if (input.mission !== undefined) updates.mission = cleanText(input.mission, 5000);
  if (input.vision !== undefined) updates.vision = cleanText(input.vision, 5000);
  if (input.audience !== undefined) updates.audience = cleanText(input.audience, 5000);
  if (input.positioning !== undefined) updates.positioning = cleanText(input.positioning, 5000);
  if (input.toneOfVoice !== undefined) updates.tone_of_voice = cleanText(input.toneOfVoice, 5000);
  if (input.values !== undefined) updates.values = cleanList(input.values);
  if (input.contentPillars !== undefined) updates.content_pillars = cleanList(input.contentPillars);
  if (input.preferredVocabulary !== undefined) updates.preferred_vocabulary = cleanList(input.preferredVocabulary, 60);
  if (input.prohibitedVocabulary !== undefined) updates.prohibited_vocabulary = cleanList(input.prohibitedVocabulary, 60);

  if (!Object.keys(updates).length) throw new Error("No brand profile fields were provided.");

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("brands")
    .update(updates)
    .eq("id", input.brandId)
    .select("id,name,website_url,mission,vision,audience,positioning,tone_of_voice,values,content_pillars,preferred_vocabulary,prohibited_vocabulary,updated_at")
    .single();
  if (error) throw new Error(error.message);
  return { brand: data };
}

export async function updateMcpBrandIdentity(userId: string, input: {
  brandId: string;
  logoUrl?: string | null;
  primaryColor?: string | null;
  secondaryColor?: string | null;
  accentColor?: string | null;
  backgroundColor?: string | null;
  textColor?: string | null;
  headingFont?: string | null;
  bodyFont?: string | null;
  visualStyle?: string | null;
  imageryRules?: string | null;
  logoRules?: string | null;
}) {
  await brandAccess(userId, input.brandId);
  const row: Record<string, unknown> = { brand_id: input.brandId };

  if (input.logoUrl !== undefined) {
    if (input.logoUrl === null || input.logoUrl.trim() === "") row.logo_url = null;
    else {
      const parsed = new URL(input.logoUrl);
      if (!["http:", "https:"].includes(parsed.protocol)) throw new Error("logoUrl must use HTTP or HTTPS.");
      row.logo_url = parsed.toString();
    }
  }
  if (input.primaryColor !== undefined) row.primary_color = color(input.primaryColor);
  if (input.secondaryColor !== undefined) row.secondary_color = color(input.secondaryColor);
  if (input.accentColor !== undefined) row.accent_color = color(input.accentColor);
  if (input.backgroundColor !== undefined) row.background_color = color(input.backgroundColor);
  if (input.textColor !== undefined) row.text_color = color(input.textColor);
  if (input.headingFont !== undefined) row.heading_font = cleanText(input.headingFont, 200);
  if (input.bodyFont !== undefined) row.body_font = cleanText(input.bodyFont, 200);
  if (input.visualStyle !== undefined) row.visual_style = cleanText(input.visualStyle, 5000);
  if (input.imageryRules !== undefined) row.imagery_rules = cleanText(input.imageryRules, 8000);
  if (input.logoRules !== undefined) row.logo_rules = cleanText(input.logoRules, 8000);

  if (Object.keys(row).length === 1) throw new Error("No brand identity fields were provided.");

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("brand_identity")
    .upsert(row, { onConflict: "brand_id" })
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  return { identity: data };
}

export async function listMcpBrandKnowledge(userId: string, input: {
  brandId: string;
  reviewStatus?: "approved" | "pending" | "rejected";
  limit?: number;
}) {
  await brandAccess(userId, input.brandId);
  const admin = createAdminClient();
  let query = admin
    .from("brand_knowledge")
    .select("id,title,knowledge_type,content,source_url,source_type,review_status,metadata,created_at,updated_at")
    .eq("brand_id", input.brandId)
    .order("created_at", { ascending: false })
    .limit(Math.min(Math.max(Number(input.limit ?? 100), 1), 300));
  if (input.reviewStatus) query = query.eq("review_status", input.reviewStatus);
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return { knowledge: data ?? [] };
}

export async function addMcpBrandKnowledge(userId: string, input: {
  brandId: string;
  title?: string;
  knowledgeType?: string;
  content: string;
  sourceUrl?: string | null;
  sourceType?: "manual" | "website" | "document" | "asset" | "research";
  metadata?: Record<string, unknown>;
}) {
  await brandAccess(userId, input.brandId);
  const content = typeof input.content === "string" ? input.content.trim() : "";
  if (!content) throw new Error("content is required.");

  let sourceUrl: string | null = null;
  if (typeof input.sourceUrl === "string" && input.sourceUrl.trim()) {
    const parsed = new URL(input.sourceUrl);
    if (!["http:", "https:"].includes(parsed.protocol)) throw new Error("sourceUrl must use HTTP or HTTPS.");
    sourceUrl = parsed.toString();
  }

  const sourceType = input.sourceType ?? "research";
  const allowedSourceTypes = new Set(["manual", "website", "document", "asset", "research"]);
  if (!allowedSourceTypes.has(sourceType)) throw new Error("Invalid sourceType.");

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("brand_knowledge")
    .insert({
      brand_id: input.brandId,
      title: cleanText(input.title, 240),
      knowledge_type: cleanText(input.knowledgeType, 100) ?? "other",
      content: content.slice(0, 40000),
      source_url: sourceUrl,
      source_type: sourceType,
      review_status: "pending",
      approved: false,
      metadata: input.metadata && typeof input.metadata === "object" && !Array.isArray(input.metadata) ? input.metadata : {},
      created_by: userId,
    })
    .select("id,title,knowledge_type,content,source_url,source_type,review_status,created_at")
    .single();
  if (error) throw new Error(error.message);
  return {
    knowledge: data,
    note: "AI-added research is saved as pending until a user explicitly approves it.",
  };
}

export async function reviewMcpBrandKnowledge(userId: string, input: {
  brandId: string;
  knowledgeId: string;
  reviewStatus: "approved" | "rejected" | "pending";
}) {
  await brandAccess(userId, input.brandId);
  if (!["approved", "rejected", "pending"].includes(input.reviewStatus)) {
    throw new Error("reviewStatus must be approved, rejected, or pending.");
  }

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("brand_knowledge")
    .update({ review_status: input.reviewStatus, approved: input.reviewStatus === "approved" })
    .eq("id", input.knowledgeId)
    .eq("brand_id", input.brandId)
    .select("id,title,review_status,updated_at")
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Brand knowledge item was not found.");
  return { knowledge: data };
}

export async function listMcpBrandAssets(userId: string, input: { brandId: string; limit?: number }) {
  await brandAccess(userId, input.brandId);
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("brand_assets")
    .select("id,name,asset_type,storage_path,mime_type,metadata,created_at")
    .eq("brand_id", input.brandId)
    .order("created_at", { ascending: false })
    .limit(Math.min(Math.max(Number(input.limit ?? 100), 1), 300));
  if (error) throw new Error(error.message);
  return { assets: data ?? [] };
}

export async function listMcpWorkspaceMembers(userId: string, input: { workspaceId: string }) {
  const workspaces = await loadMcpWorkspaceScope(userId);
  const workspace = workspaces.find((item) => item.id === input.workspaceId);
  if (!workspace) throw new Error("Workspace is not accessible to this BrandMind connection.");

  const admin = createAdminClient();
  const { data: members, error } = await admin
    .from("workspace_members")
    .select("workspace_id,user_id,role,created_at")
    .eq("workspace_id", input.workspaceId)
    .order("created_at", { ascending: true });
  if (error) throw new Error(error.message);

  const ids = [...new Set((members ?? []).map((member) => member.user_id))];
  const { data: profiles, error: profileError } = ids.length
    ? await admin.from("profiles").select("id,email,display_name").in("id", ids)
    : { data: [], error: null };
  if (profileError) throw new Error(profileError.message);
  const profileById = new Map((profiles ?? []).map((profile) => [profile.id, profile]));

  return {
    workspace: { id: workspace.id, name: workspace.name, role: workspace.role },
    members: (members ?? []).map((member) => ({
      userId: member.user_id,
      role: member.role,
      joinedAt: member.created_at,
      profile: profileById.get(member.user_id) ?? null,
    })),
  };
}
