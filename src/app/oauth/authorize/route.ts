import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createAuthorizationCode } from "@/lib/oauth/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED_SCOPES = new Set(["brandmind:read", "brandmind:write"]);

function errorRedirect(uri: string, error: string, description: string, state: string | undefined, issuer: string) {
  const url = new URL(uri);
  url.searchParams.set("error", error);
  url.searchParams.set("error_description", description);
  if (state) url.searchParams.set("state", state);
  url.searchParams.set("iss", issuer);
  return NextResponse.redirect(url);
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const clientId = url.searchParams.get("client_id") || "";
  const redirectUri = url.searchParams.get("redirect_uri") || "";
  const responseType = url.searchParams.get("response_type") || "";
  const scope = url.searchParams.get("scope") || "brandmind:read";
  const state = url.searchParams.get("state") || "";
  const resource = url.searchParams.get("resource") || url.origin;
  const codeChallenge = url.searchParams.get("code_challenge") || "";
  const codeChallengeMethod = url.searchParams.get("code_challenge_method") || "";

  const admin = createAdminClient();
  const { data: client, error: clientError } = await admin
    .from("oauth_clients")
    .select("client_id,redirect_uris")
    .eq("client_id", clientId)
    .maybeSingle();

  if (clientError || !client || !Array.isArray(client.redirect_uris) || !client.redirect_uris.includes(redirectUri)) {
    return NextResponse.json({ error: "invalid_client", error_description: "Unknown OAuth client or redirect URI." }, { status: 400 });
  }

  if (responseType !== "code" || !codeChallenge || codeChallengeMethod !== "S256") {
    return errorRedirect(redirectUri, "invalid_request", "Authorization code + PKCE with S256 is required.", state, url.origin);
  }

  if (resource !== url.origin) {
    return errorRedirect(redirectUri, "invalid_target", "The resource must be the BrandMind MCP server.", state, url.origin);
  }

  const requestedScopes = scope.split(" ").filter(Boolean);
  if (requestedScopes.some((value) => !ALLOWED_SCOPES.has(value))) {
    return errorRedirect(redirectUri, "invalid_scope", "One or more requested scopes are not supported.", state, url.origin);
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.redirect(new URL("/login?next=" + encodeURIComponent(url.toString()), url.origin));
  }

  const { code, codeHash, record } = createAuthorizationCode({
    clientId,
    redirectUri,
    userId: user.id,
    scope: requestedScopes.join(" "),
    resource,
    codeChallenge,
  });

  const { error } = await admin.from("oauth_authorization_codes").insert({
    code_hash: codeHash,
    ...record,
  });

  if (error) return errorRedirect(redirectUri, "server_error", "Unable to create the authorization code.", state, url.origin);

  const callback = new URL(redirectUri);
  callback.searchParams.set("code", code);
  callback.searchParams.set("iss", url.origin);
  if (state) callback.searchParams.set("state", state);
  return NextResponse.redirect(callback);
}
