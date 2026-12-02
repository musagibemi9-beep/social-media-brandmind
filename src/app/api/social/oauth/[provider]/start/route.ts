import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { createOAuthState, createPKCEChallenge, createPKCEVerifier, getOAuthRedirectBaseUrl, requireInstagramDirectProvider, requireProviderClient } from "@/lib/social/social-oauth";
import { createTikTokState, requireTikTokClient, TIKTOK_OAUTH_SCOPES, getTikTokRedirectUri } from "@/lib/social/tiktok-oauth";
import { getBlueskyOAuthClient, BLUESKY_OAUTH_SCOPE } from "@/lib/social/bluesky-oauth";
import type { SocialPlatform } from "@/lib/social/social-account-types";
import { PINTEREST_SCOPES } from "@/lib/social/pinterest";
import {requireVerifiedStepUp} from "@/lib/auth/require-step-up";
import { verifyOAuthStartSocialSlotCapacity } from "@/lib/billing/entitlements";

import {LINKEDIN_PAGE_SCOPES} from "@/lib/social/linkedin-pages-policy";

const LINKEDIN_BASE_SCOPES = ["openid", "profile", "email", "w_member_social"];
const LINKEDIN_SCOPES = process.env.LINKEDIN_ENABLE_POST_ANALYTICS === "true"
  ? [...LINKEDIN_BASE_SCOPES, "r_member_postAnalytics"]
  : LINKEDIN_BASE_SCOPES;
const INSTAGRAM_DIRECT_SCOPES = ["instagram_business_basic", "instagram_business_content_publish"];
const X_SCOPES = ["tweet.read", "tweet.write", "users.read", "offline.access", "media.write"];
const THREADS_SCOPES = ["threads_basic", "threads_content_publish"];
const GOOGLE_BUSINESS_SCOPES = ["https://www.googleapis.com/auth/business.manage"];
const YOUTUBE_SCOPES = ["https://www.googleapis.com/auth/youtube.readonly", "https://www.googleapis.com/auth/youtube.upload"];
const YOUTUBE_ANALYTICS_SCOPE = "https://www.googleapis.com/auth/yt-analytics.readonly";

export async function GET(request: Request, context: { params: Promise<{ provider: string }> }) {
  try {
    const { provider } = await context.params;
    const platform = provider as SocialPlatform;
    if (!["facebook", "instagram", "linkedin", "x", "threads", "youtube", "pinterest", "google_business", "tiktok", "bluesky"].includes(platform)) return NextResponse.json({ error: "Unsupported OAuth provider." }, { status: 400 });

    const requestUrl = new URL(request.url);
    const brandId = requestUrl.searchParams.get("brandId");
    const directInstagram = platform === "instagram" && requestUrl.searchParams.get("mode") === "direct";
    const linkedInPages=platform==="linkedin"&&requestUrl.searchParams.get("mode")==="pages";
    if(linkedInPages&&process.env.LINKEDIN_PAGE_CONNECTIONS_ENABLED!=="true")return NextResponse.json({error:"LinkedIn Page authorization unavailable. Contact support."},{status:503});
    if (!brandId) return NextResponse.json({ error: "brandId is required." }, { status: 400 });

    const supabase = await createClient();
    const { data: claimsData, error: claimsError } = await supabase.auth.getClaims();
    if (claimsError || !claimsData?.claims?.sub) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

    const { data: brand, error: brandError } = await supabase.from("brands").select("id, workspace_id, status").eq("id", brandId).maybeSingle();
    if (brandError || !brand) return NextResponse.json({ error: "Brand not found." }, { status: 404 });
    if (brand.status === "archived") {
      const archivedMsg = "Restore this archived brand before connecting social accounts.";
      const wantsHtml =
        request.headers.get("sec-fetch-mode") === "navigate" ||
        (request.headers.get("accept") ?? "").includes("text/html");
      if (wantsHtml) {
        return NextResponse.redirect(
          new URL(`/dashboard/brands/${encodeURIComponent(brandId)}/social-accounts?error=${encodeURIComponent(archivedMsg)}`, requestUrl.origin),
        );
      }
      return NextResponse.json({ error: archivedMsg, code: "BRAND_ARCHIVED" }, { status: 409 });
    }
    const { data: membership } = await supabase.from("workspace_members").select("workspace_id,role").eq("workspace_id", brand.workspace_id).eq("user_id", claimsData.claims.sub).maybeSingle();
    if (!membership||!["owner","admin"].includes(membership.role)) return NextResponse.json({error:"Only workspace owners and administrators can connect accounts."},{status:403});

    if(!(await requireVerifiedStepUp()))return NextResponse.json({error:"Complete two-factor authentication before connecting social accounts."},{status:403});

    const reconnectAccountIdRaw = requestUrl.searchParams.get("reconnectAccountId");
    const reconnectAccountId = reconnectAccountIdRaw?.trim() || null;
    if (reconnectAccountId) {
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(reconnectAccountId)) {
        return NextResponse.json({ error: "Invalid reconnectAccountId." }, { status: 400 });
      }
      const { data: targetAccount } = await supabase
        .from("social_accounts")
        .select("id")
        .eq("id", reconnectAccountId)
        .eq("brand_id", brandId)
        .eq("platform", platform)
        .maybeSingle();
      if (!targetAccount) {
        return NextResponse.json({ error: "Reconnect account not found for this brand and provider." }, { status: 404 });
      }
    }
    const slotCapacity = await verifyOAuthStartSocialSlotCapacity({
      brandId,
      workspaceId: brand.workspace_id,
      platform,
      reconnectAccountId,
    });
    if (!slotCapacity.allowed) {
      const message = slotCapacity.message ?? "Social account limit reached for this brand.";
      const wantsHtml =
        request.headers.get("sec-fetch-mode") === "navigate" ||
        (request.headers.get("accept") ?? "").includes("text/html");
      if (wantsHtml) {
        return NextResponse.redirect(
          new URL(`/dashboard/brands/${encodeURIComponent(brandId)}/social-accounts?error=${encodeURIComponent(message)}`, requestUrl.origin),
        );
      }
      return NextResponse.json({ error: message, code: "SOCIAL_ACCOUNT_LIMIT_REACHED" }, { status: 409 });
    }

    let config: { clientId?: string; clientKey?: string; clientSecret: string; configId?: string; authorizationUrl: string; tokenUrl: string };
    let state: string;
    let xPKCEVerifier: string | null = null;
    let redirectUri: string;

    if (platform === "tiktok") {
      config = requireTikTokClient();
      state = createTikTokState(brandId, claimsData.claims.sub);
      redirectUri = getTikTokRedirectUri(request);
      const response = NextResponse.redirect(new URL(config.authorizationUrl));
      response.cookies.set("arstarcom_tiktok_oauth", state, { httpOnly: true, secure: true, sameSite: "lax", path: "/api/social/oauth/tiktok", maxAge: 600 });
      const tiktokUrl = new URL(config.authorizationUrl);
      tiktokUrl.searchParams.set("client_key", config.clientKey!);
      tiktokUrl.searchParams.set("response_type", "code");
      tiktokUrl.searchParams.set("scope", TIKTOK_OAUTH_SCOPES.join(","));
      tiktokUrl.searchParams.set("redirect_uri", redirectUri);
      tiktokUrl.searchParams.set("state", state);
      return NextResponse.redirect(tiktokUrl);
    }

    if (platform === "bluesky") {
      const handle = requestUrl.searchParams.get("handle")?.trim().replace(/^@+/, "");
      if (!handle) return NextResponse.json({ error: "Bluesky handle is required." }, { status: 400 });
      const client = await getBlueskyOAuthClient();
      state = Buffer.from(JSON.stringify({ brandId, userId: claimsData.claims.sub, createdAt: Date.now() }), "utf8").toString("base64url");
      redirectUri = getOAuthRedirectBaseUrl(request) + "/api/social/oauth/bluesky/callback";
      const { data: stateError } = await supabase.from("social_oauth_states").insert({
        state,
        brand_id: brandId,
        user_id: claimsData.claims.sub,
        provider: platform,
        redirect_uri: redirectUri,
        code_verifier: null,
        expires_at: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
      });
      if (stateError) throw new Error("Unable to create OAuth session.");
      const authUrl = await client.authorize(handle, { state, scope: BLUESKY_OAUTH_SCOPE });
      return NextResponse.redirect(authUrl);
    }

    config = directInstagram ? requireInstagramDirectProvider() : requireProviderClient(platform);
    state = directInstagram ? "igdirect_" + createOAuthState() : linkedInPages ? "lipages_" + createOAuthState() : createOAuthState();
    xPKCEVerifier = platform === "x" ? createPKCEVerifier() : null;
    redirectUri = getOAuthRedirectBaseUrl(request) + "/api/social/oauth/" + platform + "/callback";
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();

    const { error: stateError } = await supabase.from("social_oauth_states").insert({
      state,
      brand_id: brandId,
      user_id: claimsData.claims.sub,
      provider: platform,
      redirect_uri: redirectUri,
      code_verifier: xPKCEVerifier,
      expires_at: expiresAt,
    });
    if (stateError) throw new Error("Unable to create OAuth session.");

    const url = new URL(config.authorizationUrl);
    url.searchParams.set("client_id", config.clientId!);
    url.searchParams.set("redirect_uri", redirectUri);
    url.searchParams.set("response_type", "code");
    url.searchParams.set("state", state);

    if (directInstagram) {
      url.searchParams.set("scope", INSTAGRAM_DIRECT_SCOPES.join(","));
    } else if (platform === "facebook" || platform === "instagram") {
      if (!("configId" in config) || !config.configId) throw new Error("Meta Facebook Login for Business configuration is not configured.");
      url.searchParams.set("config_id", String(config.configId));
    } else if (platform === "x") {
      url.searchParams.set("scope", X_SCOPES.join(" "));
      url.searchParams.set("code_challenge", createPKCEChallenge(xPKCEVerifier!));
      url.searchParams.set("code_challenge_method", "S256");
      url.searchParams.set("prompt", "consent");
    } else if (platform === "threads") {
      url.searchParams.set("scope", THREADS_SCOPES.join(","));
    } else if (platform === "pinterest") {
      url.searchParams.set("scope", PINTEREST_SCOPES.join(","));
    } else if (platform === "google_business") {
      url.searchParams.set("scope", GOOGLE_BUSINESS_SCOPES.join(" "));
      url.searchParams.set("access_type", "offline");
      url.searchParams.set("prompt", "consent");
    } else if (platform === "youtube") {
      const youtubeScopes=requestUrl.searchParams.get("analytics")==="1"
        ? [...YOUTUBE_SCOPES,YOUTUBE_ANALYTICS_SCOPE] : YOUTUBE_SCOPES;
      url.searchParams.set("scope", youtubeScopes.join(" "));
      url.searchParams.set("access_type", "offline");
      url.searchParams.set("prompt", "consent");
      url.searchParams.set("include_granted_scopes", "true");
    } else {
      url.searchParams.set("scope", (linkedInPages?[...LINKEDIN_BASE_SCOPES,...LINKEDIN_PAGE_SCOPES]:LINKEDIN_SCOPES).join(" "));
    }

    return NextResponse.redirect(url);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to start OAuth.";
    const requestUrl = new URL(request.url);
    const brandId = requestUrl.searchParams.get("brandId");
    const wantsHtml =
      request.headers.get("sec-fetch-mode") === "navigate" ||
      (request.headers.get("accept") ?? "").includes("text/html");
    if (wantsHtml && brandId) {
      return NextResponse.redirect(
        new URL(`/dashboard/brands/${encodeURIComponent(brandId)}/social-accounts?error=${encodeURIComponent(message)}`, requestUrl.origin),
      );
    }
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
