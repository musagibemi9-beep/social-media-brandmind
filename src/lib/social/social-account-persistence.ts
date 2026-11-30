import "server-only";
import { after } from "next/server";
import { importRecentExternalPosts } from "./social-post-import";

import { createClient } from "@/lib/supabase/server";
import type { SocialAccountSummary, SocialPlatform } from "./social-account-types";
import { inferAnalyticsPermissionState, normalizeSocialScopes } from "./social-scopes";
import { encryptSocialToken } from "./social-token-crypto";

function mapAccount(data: Record<string, unknown>): SocialAccountSummary {
  const metadata = data.metadata && typeof data.metadata === "object" && !Array.isArray(data.metadata)
    ? data.metadata as Record<string, unknown>
    : {};
  const rawAnalytics = metadata.analyticsHealth && typeof metadata.analyticsHealth === "object" && !Array.isArray(metadata.analyticsHealth)
    ? metadata.analyticsHealth as Record<string, unknown>
    : {};
  const normalizedScopes = normalizeSocialScopes(data.scopes);
  const inferredAnalytics = inferAnalyticsPermissionState(String(data.platform), normalizedScopes, {
    linkedinPostAnalyticsEnabled: process.env.LINKEDIN_ENABLE_POST_ANALYTICS === "true",
  });
  const analyticsStatus =
    inferredAnalytics.status === "permission_required" || inferredAnalytics.status === "unsupported"
      ? inferredAnalytics.status
      : ["ready", "permission_required", "error", "unsupported"].includes(String(rawAnalytics.status))
        ? rawAnalytics.status as SocialAccountSummary["analyticsStatus"]
        : inferredAnalytics.status;

  return {
    id: String(data.id), platform: data.platform as SocialPlatform,
    providerAccountId: String(data.provider_account_id),
    accountName: typeof data.account_name === "string" ? data.account_name : null,
    username: typeof data.username === "string" ? data.username : null,
    profileUrl: typeof data.profile_url === "string" ? data.profile_url : null,
    status: data.status as SocialAccountSummary["status"],
    tokenExpiresAt: typeof data.token_expires_at === "string" ? data.token_expires_at : null,
    scopes: normalizedScopes,
    lastError: typeof data.last_error === "string" ? data.last_error : null,
    analyticsStatus,
    analyticsMessage:
      inferredAnalytics.status === "permission_required" || inferredAnalytics.status === "unsupported"
        ? inferredAnalytics.message
        : typeof rawAnalytics.message === "string" ? rawAnalytics.message : inferredAnalytics.message,
    analyticsLastCheckedAt: typeof rawAnalytics.lastCheckedAt === "string" ? rawAnalytics.lastCheckedAt : null,
    analyticsLastSuccessfulSyncAt: typeof rawAnalytics.lastSuccessfulSyncAt === "string" ? rawAnalytics.lastSuccessfulSyncAt : null,
    createdAt: String(data.created_at), updatedAt: String(data.updated_at),
  };
}

async function requireBrandAccess(brandId: string, write=false) {
  const supabase = await createClient();
  const { data: claimsData, error: claimsError } = await supabase.auth.getClaims();
  if (claimsError || !claimsData?.claims?.sub) throw new Error("Authentication required.");
  const { data: brand, error: brandError } = await supabase.from("brands").select("id, workspace_id").eq("id", brandId).maybeSingle();
  if (brandError || !brand) throw new Error("Brand not found.");
  const { data: membership, error: membershipError } = await supabase.from("workspace_members").select("workspace_id,role").eq("workspace_id", brand.workspace_id).eq("user_id", claimsData.claims.sub).maybeSingle();
  if (membershipError || !membership) throw new Error("Brand access denied.");
  if(write&&!["owner","admin"].includes(membership.role))throw new Error("Only workspace owners or admins may change social connections.");
  return { supabase };
}

export async function listSocialAccounts(brandId: string): Promise<SocialAccountSummary[]> {
  const { supabase } = await requireBrandAccess(brandId);
  const { data, error } = await supabase.from("social_accounts").select("id, platform, provider_account_id, account_name, username, profile_url, status, token_expires_at, scopes, metadata, last_error, created_at, updated_at").eq("brand_id", brandId).order("created_at", { ascending: true });
  if (error) throw new Error("Unable to load social accounts.");
  // Archived historical account assignments remain in the database so old
  // publishing attempts and analytics are preserved, but must not appear
  // as selectable destinations for this brand.
  return (data ?? [])
    .filter((account) => !(account.metadata as Record<string, unknown> | null)?.brandmindArchived)
    .map(mapAccount);
}

export async function saveSocialAccount(input: {
  brandId: string; platform: SocialPlatform; providerAccountId: string; accountName?: string | null;
  username?: string | null; profileUrl?: string | null; accessToken?: string | null; refreshToken?: string | null;
  tokenExpiresAt?: string | null; refreshTokenExpiresAt?: string | null; scopes?: string[]; metadata?: Record<string, unknown>;
}): Promise<SocialAccountSummary> {
  const { supabase } = await requireBrandAccess(input.brandId,true);
  const accessTokenEncrypted = input.accessToken ? await encryptSocialToken(input.accessToken) : null;
  const refreshTokenEncrypted = input.refreshToken ? await encryptSocialToken(input.refreshToken) : null;
  const { data, error } = await supabase.from("social_accounts").upsert({
    brand_id: input.brandId, platform: input.platform, provider_account_id: input.providerAccountId,
    account_name: input.accountName ?? null, username: input.username ?? null, profile_url: input.profileUrl ?? null,
    status: "connected", access_token_encrypted: accessTokenEncrypted, refresh_token_encrypted: refreshTokenEncrypted,
    token_expires_at: input.tokenExpiresAt ?? null, refresh_token_expires_at: input.refreshTokenExpiresAt ?? null,
    scopes: normalizeSocialScopes(input.scopes ?? []), metadata: input.metadata ?? {}, last_error: null,
  }, { onConflict: "brand_id,platform,provider_account_id" }).select("id, platform, provider_account_id, account_name, username, profile_url, status, token_expires_at, scopes, metadata, last_error, created_at, updated_at").single();
  if (error || !data) {
    if (error?.code === "23514" || /Social account limit reached/i.test(error?.message ?? "")) {
      throw new Error(error?.message || "Social account limit reached for this brand. Existing accounts remain safe.");
    }
    throw new Error("Unable to save social account.");
  }
  // Import after the OAuth/connection response so it cannot delay or break sign-in.
  // A separate scheduled worker also catches missed imports and older pages.
  if (["facebook", "instagram", "bluesky", "youtube"].includes(input.platform)) {
    after(async () => {
      try {
        await importRecentExternalPosts(String(data.id), input.brandId);
      } catch (error) {
        console.warn("Background social history import pending retry:", error instanceof Error ? error.message : "Provider unavailable");
      }
    });
  }
  return mapAccount(data);
}

export async function disconnectSocialAccount(brandId: string, accountId: string): Promise<void> {
  const { supabase } = await requireBrandAccess(brandId,true);
  const { error } = await supabase.from("social_accounts").update({ status: "disconnected", access_token_encrypted: null, refresh_token_encrypted: null, updated_at: new Date().toISOString() }).eq("id", accountId).eq("brand_id", brandId);
  if (error) throw new Error("Unable to disconnect social account.");
}
