import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {requireVerifiedStepUp} from "@/lib/auth/require-step-up";
import { BLUESKY_OAUTH_SCOPE, getBlueskyOAuthClient } from "@/lib/social/bluesky-oauth";
import { verifyOAuthStartSocialSlotCapacity } from "@/lib/billing/entitlements";

function encodeOAuthContext(context: { brandId: string; createdAt: number }) {
  return Buffer.from(JSON.stringify(context), "utf8").toString("base64url");
}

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
      .select("workspace_id,role")
      .eq("workspace_id", brand.workspace_id)
      .eq("user_id", userId)
      .maybeSingle();
    if (!member||!["owner","admin"].includes(member.role)) return NextResponse.json({error:"Only owners and administrators can connect accounts."},{status:403});
    if(!(await requireVerifiedStepUp()))return NextResponse.json({error:"Complete two-factor authentication before connecting accounts."},{status:403});

    const slotCapacity = await verifyOAuthStartSocialSlotCapacity({
      brandId,
      workspaceId: brand.workspace_id,
      platform: "bluesky",
      reconnectAccountId: url.searchParams.get("reconnectAccountId"),
    });
    if (!slotCapacity.allowed) {
      const message = slotCapacity.message ?? "Social account limit reached for this brand.";
      const wantsHtml =
        request.headers.get("sec-fetch-mode") === "navigate" ||
        (request.headers.get("accept") ?? "").includes("text/html");
      if (wantsHtml) {
        return NextResponse.redirect(
          new URL(`/dashboard/brands/${encodeURIComponent(brandId)}/social-accounts?error=${encodeURIComponent(message)}`, url.origin),
        );
      }
      return NextResponse.json({ error: message, code: "SOCIAL_ACCOUNT_LIMIT_REACHED" }, { status: 409 });
    }

    // ATProto's OAuth client stores this application state inside its
    // server-side stateStore and returns it from callback(). Keep it
    // non-secret: the callback independently verifies the signed-in user.
    const oauthState = encodeOAuthContext({
      brandId,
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
      authUrl = await client.authorize(handle, { state: oauthState, scope: BLUESKY_OAUTH_SCOPE });
    } catch (error) {
      console.error("Bluesky OAuth authorize failed", {
        handle,
        brandId,
        error: error instanceof Error ? { name: error.name, message: error.message, stack: error.stack } : error,
      });
      const message = error instanceof Error ? error.message : "Unable to authorize with Bluesky.";
      return NextResponse.json({ error: message, stage: "authorize", handle }, { status: 400 });
    }

    return NextResponse.redirect(authUrl);
  } catch (error) {
    console.error("Bluesky OAuth start failed", error);
    return NextResponse.json({
      error: error instanceof Error ? error.message : "Unable to start Bluesky OAuth.",
      stage: "start",
    }, { status: 400 });
  }
}
