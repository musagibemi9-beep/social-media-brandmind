import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { checkWorkspaceBrandCreationCapacity } from "@/lib/billing/entitlements";
import { cookies } from "next/headers";
import { slugifyBrandName } from "@/lib/brand/brand-domain";
import type { ValidatedBrandInput } from "@/lib/brand/brand-validation";

export class BrandQuotaError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BrandQuotaError";
  }
}

export async function createBrandInWorkspace(workspaceId: string, input: ValidatedBrandInput) {
  const supabase = await createClient();
  const { data: claimsData, error: claimsError } = await supabase.auth.getClaims();

  if (claimsError || !claimsData?.claims?.sub) {
    throw new Error("You must be signed in to create a brand.");
  }

  const userId = claimsData.claims.sub;
  const capacity = await checkWorkspaceBrandCreationCapacity(workspaceId);
  if (!capacity.allowed) {
    throw new BrandQuotaError(capacity.message || "Workspace brand limit reached.");
  }

  const baseSlug = slugifyBrandName(input.name) || `brand-${userId.slice(0, 6)}`;
  const brandSlug = `${baseSlug}-${Math.random().toString(36).slice(2, 6)}`;

  const { data: brand, error: brandError } = await supabase
    .from("brands")
    .insert({
      workspace_id: workspaceId,
      name: input.name,
      slug: brandSlug,
      website_url: input.websiteUrl,
      mission: input.mission,
      vision: input.vision,
      audience: input.audience,
      positioning: input.positioning,
      tone_of_voice: input.toneOfVoice,
      values: input.values,
      content_pillars: input.contentPillars,
      created_by: userId,
    })
    .select("id, name, slug")
    .single();

  if (brandError || !brand) {
    throw new Error(brandError?.message || "Could not create brand inside workspace.");
  }

  return { workspace: { id: workspaceId }, brand };
}

export async function createWorkspaceAndBrand(input: ValidatedBrandInput) {
  const supabase = await createClient();
  const { data: claimsData, error: claimsError } = await supabase.auth.getClaims();

  if (claimsError || !claimsData?.claims?.sub) {
    throw new Error("You must be signed in to create a brand.");
  }

  const userId = claimsData.claims.sub;
  const workspaceSlug = slugifyBrandName(input.name) || `workspace-${userId.slice(0, 8)}`;
  const brandSlug = slugifyBrandName(input.name);

  const { data: workspace, error: workspaceError } = await supabase
    .from("workspaces")
    .insert({ name: input.name, slug: workspaceSlug, owner_id: userId })
    .select("id")
    .single();

  if (workspaceError) {
    throw new Error(workspaceError.message);
  }

  const { error: membershipError } = await supabase
    .from("workspace_members")
    .insert({ workspace_id: workspace.id, user_id: userId, role: "owner" });

  if (membershipError) {
    await supabase.from("workspaces").delete().eq("id", workspace.id);
    throw new Error(membershipError.message);
  }

  const { data: brand, error: brandError } = await supabase
    .from("brands")
    .insert({
      workspace_id: workspace.id,
      name: input.name,
      slug: brandSlug,
      website_url: input.websiteUrl,
      mission: input.mission,
      vision: input.vision,
      audience: input.audience,
      positioning: input.positioning,
      tone_of_voice: input.toneOfVoice,
      values: input.values,
      content_pillars: input.contentPillars,
      created_by: userId,
    })
    .select("id, name, slug")
    .single();

  if (brandError) {
    await supabase.from("workspace_members").delete().eq("workspace_id", workspace.id);
    await supabase.from("workspaces").delete().eq("id", workspace.id);
    throw new Error(brandError.message);
  }

  try {
    const admin = createAdminClient();
    await admin
      .from("brandmind_workspace_subscriptions")
      .upsert(
        { workspace_id: workspace.id, plan_key: "free", account_limit: 4, payment_status: "free" },
        { onConflict: "workspace_id", ignoreDuplicates: true },
      );
  } catch {
    // Do not block brand creation if service-role subscription seeding is unavailable in local tests.
  }

  return { workspace, brand };
}

export async function listMyWorkspacesAndBrands() {
  const supabase = await createClient();
  const { data: claimsData, error: claimsError } = await supabase.auth.getClaims();

  if (claimsError || !claimsData?.claims?.sub) return [];

  const { data, error } = await supabase
    .from("workspaces")
    .select("id, name, slug, brands(id, name, slug, status, website_url)")
    .order("created_at", { ascending: true });

  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function getActiveWorkspace(workspaces: Awaited<ReturnType<typeof listMyWorkspacesAndBrands>>) {
  const cookieStore = await cookies();
  const selectedId = cookieStore.get("brandmind_workspace_id")?.value;
  return workspaces.find((workspace) => workspace.id === selectedId) ?? workspaces[0] ?? null;
}
