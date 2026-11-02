import { NextResponse } from "next/server";
import { recordOperationalEvent, resolveOperationalEvent } from "@/lib/operations/monitoring";
import { createClient } from "@/lib/supabase/server";
import { exchangeTikTokCode, fetchTikTokCreatorInfo, fetchTikTokUser, getTikTokRedirectUri, verifyTikTokState } from "@/lib/social/tiktok-oauth";
import { saveSocialAccount } from "@/lib/social/social-account-persistence";

export async function GET(request: Request) {
  const url = new URL(request.url);
  let brandId: string | null = null;

  try {
    const state = url.searchParams.get("state");
    const code = url.searchParams.get("code");
    const providerError = url.searchParams.get("error");
    const providerDescription = url.searchParams.get("error_description");
    const providerLogId = url.searchParams.get("log_id");

    if (providerError || providerDescription) {
      const details = [providerError, providerDescription, providerLogId ? "TikTok log ID: " + providerLogId : null]
        .filter(Boolean)
        .join(" — ");
      throw new Error(details || "TikTok authorization was not completed.");
    }
    if (!state || !code) throw new Error("TikTok returned to BrandMind without an authorization code or state. Check the Login Kit redirect URI and app status.");

    ({ brandId } = verifyTikTokState(state));

    const supabase = await createClient();
    const { data: claims } = await supabase.auth.getClaims();
    const userId = claims?.claims?.sub;
    if (!userId) throw new Error("Authentication required.");

    const { data: brand } = await supabase.from("brands").select("id,workspace_id").eq("id", brandId).maybeSingle();
    if (!brand) throw new Error("Brand not found.");

    const { data: membership } = await supabase
      .from("workspace_members")
      .select("workspace_id")
      .eq("workspace_id", brand.workspace_id)
      .eq("user_id", userId)
      .maybeSingle();
    if (!membership) throw new Error("Brand access denied.");

    const token = await exchangeTikTokCode(code, getTikTokRedirectUri(request));
    const accessToken = String(token.access_token);
    const refreshToken = typeof token.refresh_token === "string" ? token.refresh_token : null;
    const user = await fetchTikTokUser(accessToken);
    const creator = await fetchTikTokCreatorInfo(accessToken);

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
      accountName: creator.creator_nickname || user.display_name || "TikTok account",
      username: creator.creator_username || null,
      profileUrl: creator.creator_username ? "https://www.tiktok.com/@" + creator.creator_username : null,
      accessToken,
      refreshToken,
      tokenExpiresAt: expiresAt,
      refreshTokenExpiresAt: refreshExpiresAt,
      scopes: typeof token.scope === "string" ? token.scope.split(",").filter(Boolean) : ["user.info.basic", "video.publish", "video.list"],
      metadata: {
        provider: "tiktok",
        creatorInfo: creator,
        avatarUrl: user.avatar_url ?? null,
      },
    });

    await resolveOperationalEvent("oauth:" + brandId + ":tiktok");
    return NextResponse.redirect(new URL("/dashboard/brands/" + brandId + "/social-accounts?connected=tiktok", request.url));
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
    return NextResponse.redirect(new URL(destination, request.url));
  }
}
