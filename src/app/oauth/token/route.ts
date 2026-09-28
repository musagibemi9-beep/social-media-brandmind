import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createAccessToken, createRefreshToken, hashAuthorizationCode, verifyRefreshToken } from "@/lib/oauth/server";

export const runtime = "nodejs";
const TOKEN_TTL = 3600;

export async function POST(request: Request) {
  try {
    const body = await request.formData();
    const grantType = String(body.get("grant_type") || "");
    const origin = new URL(request.url).origin;
    const resource = String(body.get("resource") || origin);

    if (resource !== origin) {
      return NextResponse.json({ error: "invalid_target", error_description: "The resource is not this BrandMind MCP server." }, { status: 400 });
    }

    const admin = createAdminClient();

    if (grantType === "authorization_code") {
      const code = String(body.get("code") || "");
      const clientId = String(body.get("client_id") || "");
      const redirectUri = String(body.get("redirect_uri") || "");
      const codeVerifier = String(body.get("code_verifier") || "");

      if (!code || !clientId || !redirectUri || !codeVerifier) {
        return NextResponse.json({ error: "invalid_request", error_description: "code, client_id, redirect_uri and code_verifier are required." }, { status: 400 });
      }

      const { data: row } = await admin.from("oauth_authorization_codes")
        .select("*")
        .eq("code_hash", hashAuthorizationCode(code))
        .eq("client_id", clientId)
        .maybeSingle();

      if (!row || row.used_at || new Date(row.expires_at).getTime() <= Date.now() || row.redirect_uri !== redirectUri) {
        return NextResponse.json({ error: "invalid_grant", error_description: "Authorization code is invalid or expired." }, { status: 400 });
      }

      const { data: client } = await admin.from("oauth_clients")
        .select("client_id,redirect_uris,token_endpoint_auth_method")
        .eq("client_id", clientId)
        .maybeSingle();

      if (!client || client.token_endpoint_auth_method !== "none" || !client.redirect_uris.includes(redirectUri)) {
        return NextResponse.json({ error: "invalid_client" }, { status: 401 });
      }

      const expectedChallenge = Buffer.from(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(codeVerifier))).toString("base64url");
      if (expectedChallenge !== row.code_challenge) {
        return NextResponse.json({ error: "invalid_grant", error_description: "PKCE verification failed." }, { status: 400 });
      }

      const { data: used } = await admin.from("oauth_authorization_codes")
        .update({ used_at: new Date().toISOString() })
        .eq("code_hash", row.code_hash)
        .is("used_at", null)
        .select("code_hash")
        .maybeSingle();

      if (!used) return NextResponse.json({ error: "invalid_grant", error_description: "Authorization code has already been used." }, { status: 400 });

      const access = createAccessToken({ userId: row.user_id, scope: row.scope, resource: row.resource });
      const refresh = createRefreshToken({ userId: row.user_id, scope: row.scope, resource: row.resource });

      return NextResponse.json({
        access_token: access.accessToken,
        token_type: "Bearer",
        expires_in: TOKEN_TTL,
        refresh_token: refresh,
        scope: row.scope,
      }, { headers: { "Cache-Control": "no-store", Pragma: "no-cache" } });
    }

    if (grantType === "refresh_token") {
      const refreshToken = String(body.get("refresh_token") || "");
      const verified = verifyRefreshToken(refreshToken, resource);
      if (!verified) return NextResponse.json({ error: "invalid_grant", error_description: "Refresh token is invalid or expired." }, { status: 400 });

      const access = createAccessToken({ userId: verified.userId, scope: verified.scope, resource });
      const refresh = createRefreshToken({ userId: verified.userId, scope: verified.scope, resource });
      return NextResponse.json({
        access_token: access.accessToken,
        token_type: "Bearer",
        expires_in: TOKEN_TTL,
        refresh_token: refresh,
        scope: verified.scope,
      }, { headers: { "Cache-Control": "no-store", Pragma: "no-cache" } });
    }

    return NextResponse.json({ error: "unsupported_grant_type" }, { status: 400 });
  } catch {
    return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  }
}
