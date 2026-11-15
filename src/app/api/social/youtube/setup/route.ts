import { NextResponse } from "next/server";
import { getOAuthRedirectBaseUrl } from "@/lib/social/social-oauth";

export async function GET(request: Request) {
  // Never expose Google client credentials or social tokens in setup diagnostics.
  return NextResponse.json({
    configured: Boolean(process.env.YOUTUBE_CLIENT_ID && process.env.YOUTUBE_CLIENT_SECRET),
    publishingEnabled: process.env.YOUTUBE_PUBLISHING_ENABLED === "true",
    callbackUrl: getOAuthRedirectBaseUrl(request) + "/api/social/oauth/youtube/callback",
    requiredScopes: ["YouTube channel access", "Upload videos"],
  }, { headers: { "Cache-Control": "no-store" } });
}
