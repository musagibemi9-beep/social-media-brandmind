import { NextResponse } from "next/server";
import { recordOperationalEvent, resolveOperationalEvent } from "@/lib/operations/monitoring";
import { createClient } from "@/lib/supabase/server";
import { BLUESKY_OAUTH_SCOPE, getBlueskyOAuthClient } from "@/lib/social/bluesky-oauth";
import { saveSocialAccount } from "@/lib/social/social-account-persistence";

type OAuthContext = {
  brandId?: string;
  createdAt?: number;
};

function decodeOAuthContext(value: string): OAuthContext {
  return JSON.parse(Buffer.from(value, "base64url").toString("utf8")) as OAuthContext;
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const stateParam = url.searchParams.get("state");
  let brandIdForRedirect: string | null = null;

  if (!stateParam) {
    return NextResponse.redirect(
      new URL("/dashboard/brands?error=" + encodeURIComponent("OAuth state is required."), request.url),
    );
  }

  try {
    const client = await getBlueskyOAuthClient();

    // client.callback() validates and consumes ATProto's own random
    // authorization state, then returns the application state supplied to
    // authorize(). This avoids relying on a cross-site browser cookie.
    const result = await client.callback(url.searchParams);

    if (typeof result.state !== "string" || !result.state) {
      throw new Error("Invalid Bluesky OAuth application state.");
    }

    let context: OAuthContext;
    try {
      context = decodeOAuthContext(result.state);
    } catch {
      throw new Error("Invalid Bluesky OAuth application state.");
    }

    const { brandId, createdAt } = context;
    brandIdForRedirect = brandId ?? null;

    if (!brandId || !createdAt || Date.now() - createdAt > 10 * 60 * 1000) {
      throw new Error("Invalid or expired Bluesky OAuth application state.");
    }

    const supabase = await createClient();
    const { data: claims } = await supabase.auth.getClaims();
    const userId = claims?.claims?.sub;
    if (!userId) {
      throw new Error("Authentication required.");
    }

    const { data: brand } = await supabase
      .from("brands")
      .select("id,workspace_id")
      .eq("id", brandId)
      .maybeSingle();
    if (!brand) throw new Error("Brand not found.");

    const { data: member } = await supabase
      .from("workspace_members")
      .select("workspace_id")
      .eq("workspace_id", brand.workspace_id)
      .eq("user_id", userId)
      .maybeSingle();
    if (!member) throw new Error("Brand access denied.");

    const session = result.session;
    const agent = new (await import("@atproto/api")).Agent(session);
    const profile = await agent.getProfile({ actor: session.did });

    await saveSocialAccount({
      brandId,
      platform: "bluesky",
      providerAccountId: session.did,
      accountName: profile.data.displayName ?? profile.data.handle,
      username: profile.data.handle,
      profileUrl: "https://bsky.app/profile/" + profile.data.handle,
      accessToken: "",
      refreshToken: null,
      tokenExpiresAt: null,
      scopes: BLUESKY_OAUTH_SCOPE.split(" "),
      metadata: {
        provider: "bluesky",
        authMethod: "oauth",
        did: session.did,
        handle: profile.data.handle,
      },
    });

    await resolveOperationalEvent("oauth:" + brandId + ":bluesky");
    return NextResponse.redirect(
      new URL("/dashboard/brands/" + brandId + "/social-accounts?connected=bluesky", request.url),
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "Bluesky OAuth failed.";
    await recordOperationalEvent({
      dedupeKey: "oauth:" + (brandIdForRedirect ?? "unknown") + ":bluesky",
      category: "oauth",
      severity: "error",
      source: "api/social/oauth/bluesky/callback",
      summary: message,
      brandId: brandIdForRedirect,
      details: {
        provider: "bluesky",
        statePresent: Boolean(stateParam),
      },
    });

    const destination = brandIdForRedirect
      ? "/dashboard/brands/" + brandIdForRedirect + "/social-accounts?error=" + encodeURIComponent(message)
      : "/dashboard/brands?error=" + encodeURIComponent(message);

    return NextResponse.redirect(new URL(destination, request.url));
  }
}
