"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getActiveWorkspace, listMyWorkspacesAndBrands } from "@/lib/workspaces/workspace-service";
import {
  normalizeGrowthSlug,
  normalizeHexColor,
  sanitizeSafePublicHref,
} from "@/lib/growth/growth-validation";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

async function authorizeBrand(rawBrandId: FormDataEntryValue | null) {
  const brandId = typeof rawBrandId === "string" ? rawBrandId : "";
  if (!UUID.test(brandId)) throw new Error("Invalid brand.");
  const client = await createClient();
  const { data: claims, error } = await client.auth.getClaims();
  if (error || !claims?.claims?.sub) redirect("/login");
  const workspace = await getActiveWorkspace(await listMyWorkspacesAndBrands());
  const brand = workspace?.brands.find((b) => b.id === brandId && b.status !== "archived");
  if (!workspace || !brand) throw new Error("Brand not authorized.");
  return { client, workspaceId: workspace.id, brand };
}

function growthBack(brandId: string, status: string): never {
  redirect(`/dashboard/growth?brand=${encodeURIComponent(brandId)}&status=${encodeURIComponent(status)}`);
}

export async function saveLinkPage(form: FormData) {
  const { client, workspaceId, brand } = await authorizeBrand(form.get("brandId"));
  const pageId = String(form.get("pageId") ?? "").trim();
  const slug = normalizeGrowthSlug(String(form.get("slug") ?? ""));
  const title = String(form.get("title") ?? "").trim().slice(0, 120);
  const bio = String(form.get("bio") ?? "").trim().slice(0, 400);
  const avatarUrl = sanitizeSafePublicHref(String(form.get("avatarUrl") ?? ""));
  const bg = normalizeHexColor(String(form.get("themeBg") ?? ""), "#0B0614");
  const fg = normalizeHexColor(String(form.get("themeFg") ?? ""), "#FFFFFF");
  const accent = normalizeHexColor(String(form.get("themeAccent") ?? ""), "#FF8A00");
  const isPublic = form.get("isPublic") === "on";

  const rawLines = String(form.get("linksText") ?? "").split(/\r?\n/);
  const links = rawLines
    .map((line) => {
      const [rawLabel, rawUrl, rawNote] = line.split("|").map((part) => part.trim());
      const url = sanitizeSafePublicHref(rawUrl);
      if (!rawLabel || !url) return null;
      return {
        label: rawLabel.slice(0, 80),
        url,
        ...(rawNote ? { note: rawNote.slice(0, 120) } : {}),
      };
    })
    .filter((entry): entry is NonNullable<typeof entry> => Boolean(entry))
    .slice(0, 20);

  if (!slug) growthBack(brand.id, "invalid_slug");

  const payload = {
    brand_id: brand.id,
    workspace_id: workspaceId,
    slug,
    title: title || brand.name,
    bio: bio || null,
    avatar_url: avatarUrl,
    theme: { bg, fg, accent },
    links,
    is_public: isPublic,
    updated_at: new Date().toISOString(),
  };

  const result = pageId && UUID.test(pageId)
    ? await client.from("arstar_link_pages").update(payload).eq("id", pageId).eq("brand_id", brand.id).select("id").maybeSingle()
    : await client.from("arstar_link_pages").insert(payload).select("id").single();

  if (result.error || !result.data) {
    if (result.error?.code === "23505") growthBack(brand.id, "slug_taken");
    growthBack(brand.id, "link_failed");
  }

  revalidatePath("/dashboard/growth");
  revalidatePath(`/l/${slug}`);
  growthBack(brand.id, "link_saved");
}

export async function saveBrandKitPage(form: FormData) {
  const { client, workspaceId, brand } = await authorizeBrand(form.get("brandId"));
  const slug = normalizeGrowthSlug(String(form.get("slug") ?? ""));
  const headline = String(form.get("headline") ?? "").trim().slice(0, 180);
  const accent = normalizeHexColor(String(form.get("accent") ?? ""), "#6500D4");
  const isPublic = form.get("isPublic") === "on";
  const showPalette = form.get("showPalette") === "on";
  const showVoice = form.get("showVoice") === "on";
  const showPillars = form.get("showPillars") === "on";

  if (!slug) growthBack(brand.id, "invalid_slug");

  const { error } = await client
    .from("arstar_brand_kit_pages")
    .upsert(
      {
        brand_id: brand.id,
        workspace_id: workspaceId,
        slug,
        headline: headline || null,
        accent,
        is_public: isPublic,
        show_palette: showPalette,
        show_voice: showVoice,
        show_pillars: showPillars,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "brand_id" },
    );

  if (error) {
    if (error.code === "23505") growthBack(brand.id, "slug_taken");
    growthBack(brand.id, "kit_failed");
  }

  revalidatePath("/dashboard/growth");
  revalidatePath(`/kit/${slug}`);
  growthBack(brand.id, "kit_saved");
}

export async function addCompetitor(form: FormData) {
  const { client, workspaceId, brand } = await authorizeBrand(form.get("brandId"));
  const platform = String(form.get("platform") ?? "").trim().toLowerCase().slice(0, 40);
  const handle = String(form.get("handle") ?? "").trim().replace(/^@+/, "").slice(0, 100);
  const displayName = String(form.get("displayName") ?? "").trim().slice(0, 120);
  const profileUrl = sanitizeSafePublicHref(String(form.get("profileUrl") ?? ""));
  const followersRaw = Number(form.get("followers"));
  const postsRaw = Number(form.get("posts"));
  const followers = Number.isFinite(followersRaw) && followersRaw >= 0 ? Math.trunc(followersRaw) : null;
  const posts = Number.isFinite(postsRaw) && postsRaw >= 0 ? Math.trunc(postsRaw) : null;

  if (!platform || !handle) growthBack(brand.id, "competitor_invalid");

  const nowIso = new Date().toISOString();
  const { data: comp, error } = await client
    .from("arstar_competitors")
    .insert({
      brand_id: brand.id,
      workspace_id: workspaceId,
      platform,
      handle,
      display_name: displayName || null,
      profile_url: profileUrl,
      followers,
      posts,
      last_synced_at: followers !== null || posts !== null ? nowIso : null,
    })
    .select("id")
    .single();

  if (error || !comp) {
    if (error?.code === "23505") growthBack(brand.id, "competitor_exists");
    growthBack(brand.id, "competitor_failed");
  }

  if (followers !== null || posts !== null) {
    await client.from("arstar_competitor_snapshots").insert({
      competitor_id: comp.id,
      followers,
      posts,
    });
  }

  revalidatePath("/dashboard/growth");
  growthBack(brand.id, "competitor_added");
}

export async function recordCompetitorSnapshot(form: FormData) {
  const { client, workspaceId, brand } = await authorizeBrand(form.get("brandId"));
  const competitorId = String(form.get("competitorId") ?? "");
  if (!UUID.test(competitorId)) growthBack(brand.id, "competitor_invalid");

  const followersRaw = Number(form.get("followers"));
  const postsRaw = Number(form.get("posts"));
  const engagementRaw = String(form.get("engagement") ?? "").trim();
  const followers = Number.isFinite(followersRaw) && followersRaw >= 0 ? Math.trunc(followersRaw) : null;
  const posts = Number.isFinite(postsRaw) && postsRaw >= 0 ? Math.trunc(postsRaw) : null;
  const engagement = engagementRaw && Number.isFinite(Number(engagementRaw)) && Number(engagementRaw) >= 0
    ? Number(engagementRaw)
    : null;

  if (followers === null && posts === null && engagement === null) {
    growthBack(brand.id, "competitor_invalid");
  }

  const { data: existing } = await client
    .from("arstar_competitors")
    .select("id")
    .eq("id", competitorId)
    .eq("brand_id", brand.id)
    .eq("workspace_id", workspaceId)
    .maybeSingle();

  if (!existing) growthBack(brand.id, "competitor_failed");

  const { error: snapError } = await client.from("arstar_competitor_snapshots").insert({
    competitor_id: competitorId,
    followers,
    posts,
    engagement,
  });

  if (snapError) growthBack(brand.id, "snapshot_failed");

  await client
    .from("arstar_competitors")
    .update({
      ...(followers !== null ? { followers } : {}),
      ...(posts !== null ? { posts } : {}),
      last_synced_at: new Date().toISOString(),
    })
    .eq("id", competitorId)
    .eq("brand_id", brand.id);

  revalidatePath("/dashboard/growth");
  growthBack(brand.id, "snapshot_saved");
}

export async function removeCompetitor(form: FormData) {
  const { client, workspaceId, brand } = await authorizeBrand(form.get("brandId"));
  const competitorId = String(form.get("competitorId") ?? "");
  if (!UUID.test(competitorId)) growthBack(brand.id, "competitor_invalid");

  await client
    .from("arstar_competitors")
    .delete()
    .eq("id", competitorId)
    .eq("brand_id", brand.id)
    .eq("workspace_id", workspaceId);

  revalidatePath("/dashboard/growth");
  growthBack(brand.id, "competitor_removed");
}
