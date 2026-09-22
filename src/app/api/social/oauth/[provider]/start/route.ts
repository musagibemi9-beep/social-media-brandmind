import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createOAuthState, getOAuthRedirectBaseUrl, requireProviderClient } from "@/lib/social/social-oauth";
import type { SocialPlatform } from "@/lib/social/social-account-types";

const LINKEDIN_SCOPES = ["openid", "profile", "email", "w_member_social"];

export async function GET(request: Request, context: { params: Promise<{ provider: string }> }) {
  try {
    const { provider } = await context.params;
    const platform = provider as SocialPlatform;
    if (!["facebook", "instagram", "linkedin"].includes(platform)) return NextResponse.json({ error: "Unsupported OAuth provider." }, { status: 400 });
    const brandId = new URL(request.url).searchParams.get("brandId");
    if (!brandId) return NextResponse.json({ error: "brandId is required." }, { status: 400 });

    const supabase = await createClient();
    const { data: claimsData, error: claimsError } = await supabase.auth.getClaims();
    if (claimsError || !claimsData?.claims?.sub) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

    const { data: brand, error: brandError } = await supabase.from("brands").select("id, workspace_id").eq("id", brandId).maybeSingle();
    if (brandError || !brand) return NextResponse.json({ error: "Brand not found." }, { status: 404 });
    const { data: membership } = await supabase.from("workspace_members").select("workspace_id").eq("workspace_id", brand.workspace_id).eq("user_id", claimsData.claims.sub).maybeSingle();
    if (!membership) return NextResponse.json({ error: "Brand access denied." }, { status: 403 });

    const config = requireProviderClient(platform);
    const state = createOAuthState();
    const redirectUri = `${getOAuthRedirectBaseUrl(request)}/api/social/oauth/${platform}/callback`;
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();
    const { error: stateError } = await supabase.from("social_oauth_states").insert({
      state,
      brand_id: brandId,
      user_id: claimsData.claims.sub,
      provider: platform,
      redirect_uri: redirectUri,
      expires_at: expiresAt,
    });
    if (stateError) throw new Error("Unable to create OAuth session.");

    const url = new URL(config.authorizationUrl);
    url.searchParams.set("client_id", config.clientId);
    url.searchParams.set("redirect_uri", redirectUri);
    url.searchParams.set("response_type", "code");
    url.searchParams.set("state", state);

    if (platform === "facebook" || platform === "instagram") {
      if (!config.configId) throw new Error("Meta Facebook Login for Business configuration is not configured.");
      // Facebook Login for Business uses the saved configuration to define
      // assets and permissions. Sending a scope list here can cause Meta to
      // reject permissions that are valid but not configured for this flow.
      url.searchParams.set("config_id", config.configId);
    } else {
      url.searchParams.set("scope", LINKEDIN_SCOPES.join(" "));
    }

    return NextResponse.redirect(url);
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to start OAuth." }, { status: 400 });
  }
}
