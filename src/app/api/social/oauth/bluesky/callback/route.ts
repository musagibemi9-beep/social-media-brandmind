import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getBlueskyOAuthClient } from "@/lib/social/bluesky-oauth";
import { saveSocialAccount } from "@/lib/social/social-account-persistence";

const OAUTH_CONTEXT_COOKIE = "brandmind_bluesky_oauth_context";

type OAuthContext = {
  state?: string;
  brandId?: string;
  userId?: string;
  createdAt?: number;
};

export async function GET(request: Request) {
  const url = new URL(request.url);
  const stateParam = url.searchParams.get("state");
  const contextCookie = request.headers.get("cookie")?.match(
    new RegExp("(?:^|;\\s*)" + OAUTH_CONTEXT_COOKIE.replace(/[.*+?^{}()|[\\]\\\\]/g, "\\$&") + "=([^;]*)"),
  )?.[1];

  let context: OAuthContext | null = null;
  if (contextCookie) {
    try {
      context = JSON.parse(decodeURIComponent(contextCookie)) as OAuthContext;
    } catch {
      context = null;
    }
  }

  let brandIdForRedirect = context?.brandId ?? null;

  if (!stateParam) {
    return NextResponse.redirect(
      new URL(
        brandIdForRedirect
          ? "/dashboard/brands/" + brandIdForRedirect + "/social-accounts?error=" + encodeURIComponent("OAuth state is required.")
          : "/dashboard/brands",
        request.url,
      ),
    );
  }

  try {
    const client = await getBlueskyOAuthClient();
    const result = await client.callback(url.searchParams);

    const applicationState = result.state;
    if (typeof applicationState !== "string") {
      throw new Error("Invalid Bluesky OAuth application state.");
    }

    if (!context || context.state !== applicationState) {
      throw new Error("Bluesky OAuth context validation failed. Please try connecting again.");
    }

    const { brandId, userId, createdAt } = context;
    brandIdForRedirect = brandId ?? null;

    if (!brandId || !userId || !createdAt || Date.now() - createdAt > 10 * 60 * 1000) {
      throw new Error("Invalid or expired Bluesky OAuth application state.");
    }

    const supabase = await createClient();
    const { data: claims } = await supabase.auth.getClaims();
    if (claims?.claims?.sub !== userId) {
      throw new Error("Bluesky OAuth user validation failed.");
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
      scopes: ["atproto"],
      metadata: {
        provider: "bluesky",
        authMethod: "oauth",
        did: session.did,
        handle: profile.data.handle,
      },
    });

    const response = NextResponse.redirect(
      new URL("/dashboard/brands/" + brandId + "/social-accounts?connected=bluesky", request.url),
    );
    response.cookies.delete(OAUTH_CONTEXT_COOKIE);
    return response;
  } catch (error) {
    const message = error instanceof Error ? error.message : "Bluesky OAuth failed.";
    console.error("Bluesky OAuth callback failed", {
      brandId: brandIdForRedirect,
      statePresent: Boolean(stateParam),
      error: message,
    });

    const destination = brandIdForRedirect
      ? "/dashboard/brands/" + brandIdForRedirect + "/social-accounts?error=" + encodeURIComponent(message)
      : "/dashboard/brands?error=" + encodeURIComponent(message);

    const response = NextResponse.redirect(new URL(destination, request.url));
    response.cookies.delete(OAUTH_CONTEXT_COOKIE);
    return response;
  }
}
