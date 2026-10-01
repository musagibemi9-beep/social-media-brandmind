import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getBlueskyOAuthClient } from "@/lib/social/bluesky-oauth";
import { saveSocialAccount } from "@/lib/social/social-account-persistence";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const stateParam = url.searchParams.get("state");
  if (!stateParam) return NextResponse.json({ error: "OAuth state is required." }, { status: 400 });

  let brandIdForRedirect: string | null = null;

  try {
    const client = await getBlueskyOAuthClient();
    const result = await client.callback(url.searchParams);

    const applicationState = result.state;
    if (typeof applicationState !== "string") {
      return NextResponse.json({ error: "Invalid Bluesky OAuth application state." }, { status: 400 });
    }

    let oauthState: { brandId?: string; userId?: string; createdAt?: number };
    try {
      oauthState = JSON.parse(applicationState);
    } catch {
      return NextResponse.json({ error: "Invalid Bluesky OAuth application state." }, { status: 400 });
    }

    const { brandId, userId, createdAt } = oauthState;
    brandIdForRedirect = brandId ?? null;

    if (!brandId || !userId || !createdAt || Date.now() - createdAt > 10 * 60 * 1000) {
      return NextResponse.json({ error: "Invalid or expired Bluesky OAuth application state." }, { status: 400 });
    }

    const supabase = await createClient();
    const { data: claims } = await supabase.auth.getClaims();
    if (claims?.claims?.sub !== userId) {
      return NextResponse.json({ error: "Bluesky OAuth user validation failed." }, { status: 403 });
    }

    const { data: brand } = await supabase
      .from("brands")
      .select("id,workspace_id")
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
      accessToken: String((session as any).accessToken ?? (session as any).tokenSet?.access_token ?? ""),
      refreshToken: typeof (session as any).refreshToken === "string"
        ? session.refreshToken
        : typeof (session as any).tokenSet?.refresh_token === "string"
          ? session.tokenSet.refresh_token
          : null,
      tokenExpiresAt: typeof (session as any).expiresAt === "number"
        ? new Date(session.expiresAt).toISOString()
        : typeof (session as any).tokenSet?.expires_at === "number"
          ? new Date(session.tokenSet.expires_at).toISOString()
          : null,
      scopes: ["atproto"],
      metadata: {
        provider: "bluesky",
        authMethod: "oauth",
        did: session.did,
        handle: profile.data.handle,
      },
    });

    return NextResponse.redirect(
      new URL("/dashboard/brands/" + brandId + "/social-accounts?connected=bluesky", request.url),
    );
  } catch (error) {
    const destination = brandIdForRedirect
      ? "/dashboard/brands/" + brandIdForRedirect + "/social-accounts?error="
      : "/dashboard/brands";
    if (brandIdForRedirect) {
      return NextResponse.redirect(
        new URL(destination + encodeURIComponent(error instanceof Error ? error.message : "Bluesky OAuth failed."), request.url),
      );
    }
    return NextResponse.redirect(new URL(destination, request.url));
  }
}
