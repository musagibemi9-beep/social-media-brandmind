import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {requireVerifiedStepUp} from "@/lib/auth/require-step-up";
import { createTikTokState, getTikTokRedirectUri, requireTikTokClient, TIKTOK_OAUTH_SCOPES } from "@/lib/social/tiktok-oauth";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const brandId = url.searchParams.get("brandId");
    if (!brandId) return NextResponse.json({ error: "brandId is required." }, { status: 400 });

    const supabase = await createClient();
    const { data: claims } = await supabase.auth.getClaims();
    const userId = claims?.claims?.sub;
    if (!userId) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

    const { data: brand } = await supabase.from("brands").select("id,workspace_id").eq("id", brandId).maybeSingle();
    if (!brand) return NextResponse.json({ error: "Brand not found." }, { status: 404 });

    const { data: membership } = await supabase
      .from("workspace_members")
      .select("workspace_id,role")
      .eq("workspace_id", brand.workspace_id)
      .eq("user_id", userId)
      .maybeSingle();
    if (!membership||!["owner","admin"].includes(membership.role)) return NextResponse.json({ error:"Only owners and administrators can connect accounts." }, { status: 403 });

    if(!(await requireVerifiedStepUp()))return NextResponse.json({error:"Complete two-factor authentication before connecting accounts."},{status:403});
    const config = requireTikTokClient();
    const redirectUri = getTikTokRedirectUri(request);
    const authUrl = new URL(config.authorizationUrl);
    authUrl.searchParams.set("client_key", config.clientKey);
    authUrl.searchParams.set("response_type", "code");
    authUrl.searchParams.set("scope", TIKTOK_OAUTH_SCOPES.join(","));
    authUrl.searchParams.set("redirect_uri", redirectUri);
    const oauthState = createTikTokState(brandId, userId);
    authUrl.searchParams.set("state", oauthState);

    const response = NextResponse.redirect(authUrl);
    response.cookies.set("brandmind_tiktok_oauth", oauthState, {
      httpOnly: true, secure: true, sameSite: "lax",
      path: "/api/social/oauth/tiktok", maxAge: 600,
    });
    return response;
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to start TikTok OAuth." }, { status: 400 });
  }
}
