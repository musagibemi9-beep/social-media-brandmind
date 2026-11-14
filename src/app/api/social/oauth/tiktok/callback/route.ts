import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { recordOperationalEvent, resolveOperationalEvent } from "@/lib/operations/monitoring";
import { createClient } from "@/lib/supabase/server";
import { exchangeTikTokCode, fetchTikTokCreatorInfo, fetchTikTokUser, getTikTokRedirectUri, verifyTikTokState } from "@/lib/social/tiktok-oauth";
import { saveSocialAccount } from "@/lib/social/social-account-persistence";

function redirectWithClearedState(request: Request, path: string) {
  const response = NextResponse.redirect(new URL(path, request.url));
  response.cookies.set("brandmind_tiktok_oauth", "", {
    path: "/api/social/oauth/tiktok", maxAge: 0,
  });
  return response;
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  let brandId: string | null = null;

  try {
    const state = url.searchParams.get("state");
    const code = url.searchParams.get("code");
    const providerError = url.searchParams.get("error");
    const providerDescription = url.searchParams.get("error_description");
    const providerLogId = url.searchParams.get("log_id");

    const browserState = (await cookies()).get("brandmind_tiktok_oauth")?.value;
    if (!state || !browserState || state !== browserState)
      throw new Error("TikTok authorization session expired or does not match this browser. Start the connection again.");

    const verified = verifyTikTokState(state);
    brandId = verified.brandId;

    if (providerError || providerDescription) {
      const details = [providerError, providerDescription, providerLogId ? "TikTok log ID: " + providerLogId : null]
        .filter(Boolean)
        .join(" — ");
      throw new Error(details || "TikTok authorization was not completed.");
    }
    if (!code) throw new Error("TikTok did not return an authorization code. Check the Login Kit redirect URI and app status.");

    const supabase = await createClient();
    const { data: claims } = await supabase.auth.getClaims();
    const userId = claims?.claims?.sub;
    if (!userId) throw new Error("Authentication required.");
    if (userId !== verified.userId) throw new Error("TikTok authorization belongs to a different BrandMind session.");

    const { data: brand } = await supabase.from("brands").select("id,workspace_id").eq("id", brandId).maybeSingle();
    if (!brand) throw new Error("Brand not found.");

    const { data: membership } = await supabase
      .from("workspace_members")
      .select("workspace_id,role")
      .eq("workspace_id", brand.workspace_id)
      .eq("user_id", userId)
      .maybeSingle();
    if (!membership || !["owner","admin"].includes(membership.role)) throw new Error("Brand admin access required.");

    const token = await exchangeTikTokCode(code, getTikTokRedirectUri(request));
    const accessToken = String(token.access_token);
    const refreshToken = typeof token.refresh_token === "string" ? token.refresh_token : null;
    const user = await fetchTikTokUser(accessToken);
    // Login Kit can succeed before Direct Post is approved by TikTok.
    // Preserve the valid account connection even when creator_info access is unavailable.
    const grantedScopes = (typeof token.scope === "string" ? token.scope : url.searchParams.get("scopes") ?? "")
      .split(/[\s,]+/).map(scope => scope.trim()).filter(Boolean);
    let creator: Awaited<ReturnType<typeof fetchTikTokCreatorInfo>> | null = null;
    let creatorInfoIssue: string | null = null;
    if (grantedScopes.includes("video.publish")) {
      try {
        creator = await fetchTikTokCreatorInfo(accessToken);
      } catch (error) {
        creatorInfoIssue = error instanceof Error ? error.message.slice(0, 220) : "TikTok Direct Post access could not be verified.";
      }
    } else {
      creatorInfoIssue = "TikTok has not granted video.publish for this account.";
    }

    const expiresAt = typeof token.expires_in === "number"
      ? new Date(Date.now() + token.expires_in * 1000).toISOString()
      : null;
    const refreshExpiresAt = typeof token.refresh_expires_in === "number"
      ? new Date(Date.now() + token.refresh_expires_in * 1000).toISOString()
      : null;

    await saveSocialAccount({
      brandId,
      platform: "tiktok",
      providerAccountId: String(token.open_id || user.open_id),
      accountName: creator?.creator_nickname || user.display_name || "TikTok account",
      username: creator?.creator_username || null,
      profileUrl: creator?.creator_username ? "https://www.tiktok.com/@" + creator.creator_username : null,
      accessToken,
      refreshToken,
      tokenExpiresAt: expiresAt,
      refreshTokenExpiresAt: refreshExpiresAt,
      scopes: grantedScopes,
      metadata: {
        provider: "tiktok",
        creatorInfo: creator,
        creatorInfoIssue,
        publishingPermissionVerified: grantedScopes.includes("video.publish") && Boolean(creator),
        avatarUrl: user.avatar_url ?? null,
      },
    });

    await resolveOperationalEvent("oauth:" + brandId + ":tiktok");
    return redirectWithClearedState(request, "/dashboard/brands/" + brandId + "/social-accounts?connected=tiktok" + (creator ? "" : "&publishing=pending"));
  } catch (error) {
    const message = error instanceof Error ? error.message : "TikTok OAuth failed.";
    await recordOperationalEvent({
      dedupeKey: "oauth:" + (brandId ?? "unknown") + ":tiktok",
      category: "oauth",
      severity: "error",
      source: "api/social/oauth/tiktok/callback",
      summary: message,
      brandId,
      details: { provider: "tiktok" },
    });
    const destination = brandId
      ? "/dashboard/brands/" + brandId + "/social-accounts?error=" + encodeURIComponent(message)
      : "/dashboard/brands?error=" + encodeURIComponent(message);
    return redirectWithClearedState(request, destination);
  }
}
