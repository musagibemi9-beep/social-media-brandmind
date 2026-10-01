import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createBlueskyOAuthStore, getBlueskyOAuthClient } from "@/lib/social/bluesky-oauth";
import { saveSocialAccount } from "@/lib/social/social-account-persistence";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const stateId = url.searchParams.get("state");
  if (!stateId) return NextResponse.json({ error: "OAuth state is required." }, { status: 400 });

  const supabase = await createClient();
  const oauthStore = createBlueskyOAuthStore();
  const { data: state } = await oauthStore.from("bluesky_oauth_states").select("id,brand_id,user_id,expires_at").eq("id", stateId).maybeSingle();
  if (!state || !state.brand_id || !state.user_id) return NextResponse.json({ error: "Invalid Bluesky OAuth state." }, { status: 400 });
  if (new Date(state.expires_at).getTime() < Date.now()) return NextResponse.redirect(new URL("/dashboard/brands/" + state.brand_id + "/social-accounts?error=Bluesky%20OAuth%20session%20expired.", request.url));

  try {
    const client = await getBlueskyOAuthClient();
    const result = await client.callback(url.searchParams);
    const session = result.session;
    const agent = new (await import("@atproto/api")).Agent(session);
    const profile = await agent.getProfile({ actor: session.did });

    await saveSocialAccount({
      brandId: state.brand_id,
      platform: "bluesky",
      providerAccountId: session.did,
      accountName: profile.data.displayName ?? profile.data.handle,
      username: profile.data.handle,
      profileUrl: "https://bsky.app/profile/" + profile.data.handle,
      accessToken: String((session as any).accessToken ?? (session as any).tokenSet?.access_token ?? ""),
      refreshToken: typeof (session as any).refreshToken === "string" ? (session as any).refreshToken : typeof (session as any).tokenSet?.refresh_token === "string" ? (session as any).tokenSet.refresh_token : null,
      tokenExpiresAt: typeof (session as any).expiresAt === "number" ? new Date((session as any).expiresAt).toISOString() : typeof (session as any).tokenSet?.expires_at === "number" ? new Date((session as any).tokenSet.expires_at).toISOString() : null,
      scopes: ["atproto"],
      metadata: { provider: "bluesky", authMethod: "oauth", did: session.did, handle: profile.data.handle },
    });

    await supabase.from("bluesky_oauth_states").delete().eq("id", stateId);
    return NextResponse.redirect(new URL("/dashboard/brands/" + state.brand_id + "/social-accounts?connected=bluesky", request.url));
  } catch (error) {
    return NextResponse.redirect(new URL("/dashboard/brands/" + state.brand_id + "/social-accounts?error=" + encodeURIComponent(error instanceof Error ? error.message : "Bluesky OAuth failed."), request.url));
  }
}
