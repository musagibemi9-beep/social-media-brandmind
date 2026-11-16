import { NextResponse } from "next/server";
import { getOAuthRedirectBaseUrl } from "@/lib/social/social-oauth";

export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  return NextResponse.json({
    configured: Boolean(process.env.PINTEREST_APP_ID && process.env.PINTEREST_APP_SECRET),
    publishingEnabled: process.env.PINTEREST_PUBLISHING_ENABLED === "true",
    callbackUrl: getOAuthRedirectBaseUrl(request) + "/api/social/oauth/pinterest/callback",
    requiredScopes: ["user_accounts:read","boards:read","pins:read","pins:write"],
  }, {headers: {"Cache-Control":"no-store"}});
}
