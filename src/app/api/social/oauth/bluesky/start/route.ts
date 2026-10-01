import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getBlueskyOAuthClient } from "@/lib/social/bluesky-oauth";

const OAUTH_CONTEXT_COOKIE = "brandmind_bluesky_oauth_context";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const brandId = url.searchParams.get("brandId");
    const handle = url.searchParams.get("handle")?.trim().replace(/^@+/, "");
    if (!brandId || !handle) {
      return NextResponse.json({ error: "brandId and Bluesky handle are required." }, { status: 400 });
    }

    const supabase = await createClient();
    const { data: claims } = await supabase.auth.getClaims();
    const userId = claims?.claims?.sub;
    if (!userId) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

    const { data: brand } = await supabase
      .from("brands")
      .select("id, workspace_id")
      .eq("id", brandId)
      .maybeSingle();
    if (!brand) return NextResponse.json({ error: "Brand not found." }, { status: 404 });

    const { data: member } = await supabase
      .from("workspace_members")
      .select("workspace_id")
      .eq("workspace_id", brand.workspace_id)
      .eq("user_id", userId)
      .maybeSingle();
    if (!member) return NextResponse.json({ error: "Brand access denied." }, { status: 403 });

    // Keep application state opaque/random. The browser cookie carries the
    // short-lived context needed to return to the correct BrandMind brand.
    const oauthState = crypto.randomUUID();
    const oauthContext = JSON.stringify({
      state: oauthState,
      brandId,
      userId,
      createdAt: Date.now(),
    });

    let client;
    try {
      client = await getBlueskyOAuthClient();
    } catch (error) {
      console.error("Bluesky OAuth client initialization failed", error);
      return NextResponse.json({
        error: error instanceof Error ? error.message : "Unable to initialize Bluesky OAuth client.",
        stage: "client",
      }, { status: 400 });
    }

    let authUrl: URL;
    try {
      authUrl = await client.authorize(handle, { state: oauthState, scope: "atproto" });
    } catch (error) {
      console.error("Bluesky OAuth authorize failed", {
        handle,
        brandId,
        error: error instanceof Error ? { name: error.name, message: error.message, stack: error.stack } : error,
      });
      const message = error instanceof Error ? error.message : "Unable to authorize with Bluesky.";
      return NextResponse.json({ error: message, stage: "authorize", handle }, { status: 400 });
    }

    const response = NextResponse.redirect(authUrl);
    response.cookies.set(OAUTH_CONTEXT_COOKIE, oauthContext, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 10 * 60,
      path: "/",
    });
    return response;
  } catch (error) {
    console.error("Bluesky OAuth start failed", error);
    return NextResponse.json({
      error: error instanceof Error ? error.message : "Unable to start Bluesky OAuth.",
      stage: "start",
    }, { status: 400 });
  }
}
