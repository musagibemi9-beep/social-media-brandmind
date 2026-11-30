import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createOAuthState, createPKCEChallenge, createPKCEVerifier, getOAuthRedirectBaseUrl, requireInstagramDirectProvider, requireProviderClient } from "@/lib/social/social-oauth";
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
    if (!["facebook", "instagram", "linkedin", "x", "threads", "youtube", "pinterest", "google_business"].includes(platform)) return NextResponse.json({ error: "Unsupported OAuth provider." }, { status: 400 });

    const requestUrl = new URL(request.url);
    const brandId = requestUrl.searchParams.get("brandId");
    const directInstagram = platform === "instagram" && requestUrl.searchParams.get("mode") === "direct";
    const linkedInPages=platform==="linkedin"&&requestUrl.searchParams.get("mode")==="pages";
    if(linkedInPages&&process.env.LINKEDIN_PAGE_CONNECTIONS_ENABLED!=="true")return NextResponse.json({error:"LinkedIn Page authorization unavailable. Contact support."},{status:503});
    if (!brandId) return NextResponse.json({ error: "brandId is required." }, { status: 400 });

    const supabase = await createClient();
    const { data: claimsData, error: claimsError } = await supabase.auth.getClaims();
    if (claimsError || !claimsData?.claims?.sub) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

    const { data: brand, error: brandError } = await supabase.from("brands").select("id, workspace_id").eq("id", brandId).maybeSingle();
    if (brandError || !brand) return NextResponse.json({ error: "Brand not found." }, { status: 404 });
    const { data: membership } = await supabase.from("workspace_members").select("workspace_id,role").eq("workspace_id", brand.workspace_id).eq("user_id", claimsData.claims.sub).maybeSingle();
    if (!membership||!["owner","admin"].includes(membership.role)) return NextResponse.json({error:"Only workspace owners and administrators can connect accounts."},{status:403});

    if(!(await requireVerifiedStepUp()))return NextResponse.json({error:"Complete two-factor authentication before connecting social accounts."},{status:403});

    const reconnectAccountId = requestUrl.searchParams.get("reconnectAccountId");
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

    const config = directInstagram ? requireInstagramDirectProvider() : requireProviderClient(platform);
    const state = directInstagram ? "igdirect_" + createOAuthState() : linkedInPages?"lipages_"+createOAuthState():createOAuthState();
    const xPKCEVerifier = platform === "x" ? createPKCEVerifier() : null;
    const redirectUri = getOAuthRedirectBaseUrl(request) + "/api/social/oauth/" + platform + "/callback";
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
    url.searchParams.set("client_id", config.clientId);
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
