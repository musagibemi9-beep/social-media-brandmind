import { NextRequest, NextResponse } from "next/server";
import { randomBytes, timingSafeEqual } from "crypto";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createAuthorizationCode } from "@/lib/oauth/server";
import { requestedScopesAreAllowed } from "@/lib/oauth/permissions";
import { requireVerifiedStepUp } from "@/lib/auth/require-step-up";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const COOKIE = "brandmind_oauth_consent";

type Params = { clientId: string; redirectUri: string; responseType: string; scope: string; state: string; resource: string; codeChallenge: string; codeChallengeMethod: string };
type Validated = { params: Params; clientName: string; issuer: string };

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] ?? c));
}

function errorRedirect(uri: string, error: string, description: string, state: string, issuer: string) {
  const url = new URL(uri);
  url.searchParams.set("error", error);
  url.searchParams.set("error_description", description);
  if (state) url.searchParams.set("state", state);
  url.searchParams.set("iss", issuer);
  return NextResponse.redirect(url, 303);
}

function extract(source: URLSearchParams, origin: string): Params {
  return {
    clientId: source.get("client_id") || "",
    redirectUri: source.get("redirect_uri") || "",
    responseType: source.get("response_type") || "",
    scope: source.get("scope") || "brandmind:read",
    state: source.get("state") || "",
    resource: source.get("resource") || origin,
    codeChallenge: source.get("code_challenge") || "",
    codeChallengeMethod: source.get("code_challenge_method") || "",
  };
}

async function validate(p: Params, issuer: string): Promise<Validated | NextResponse> {
  const admin = createAdminClient();
  const { data: client, error } = await admin.from("oauth_clients")
    .select("client_id,client_name,redirect_uris")
    .eq("client_id", p.clientId)
    .maybeSingle();
  if (error || !client || !Array.isArray(client.redirect_uris) || !client.redirect_uris.includes(p.redirectUri)) {
    return NextResponse.json({ error: "invalid_client", error_description: "Unknown OAuth client or redirect URI." }, { status: 400 });
  }
  if (p.responseType !== "code" || !/^[A-Za-z0-9_-]{43,128}$/.test(p.codeChallenge) || p.codeChallengeMethod !== "S256") {
    return errorRedirect(p.redirectUri, "invalid_request", "Authorization code + PKCE (S256) is required.", p.state, issuer);
  }
  if (p.resource !== issuer) return errorRedirect(p.redirectUri, "invalid_target", "Incorrect BrandMind API resource.", p.state, issuer);
  if (!requestedScopesAreAllowed(p.scope)) {
    return errorRedirect(p.redirectUri, "invalid_scope", "Unsupported OAuth scopes.", p.state, issuer);
  }
  return { params: p, issuer, clientName: typeof client.client_name === "string" ? client.client_name.slice(0, 200) : "External AI client" };
}

function consentPage(authorized: Validated, csrf: string) {
  const p = authorized.params;
  const fields: Record<string,string> = {
    client_id: p.clientId, redirect_uri: p.redirectUri, response_type: p.responseType,
    scope: p.scope, state: p.state, resource: p.resource,
    code_challenge: p.codeChallenge, code_challenge_method: p.codeChallengeMethod, csrf,
  };
  const inputs = Object.entries(fields).map(([k,v]) => '<input type="hidden" name="'+escapeHtml(k)+'" value="'+escapeHtml(v)+'">').join("");
  const grants = p.scope.split(/\s+/).map(s => '<li>'+escapeHtml(s)+'</li>').join("");
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Connect to ARSTARCOM</title><style>body{font-family:system-ui,Arial;background:#f5f7fa;color:#0f2437;margin:0;padding:28px}.card{max-width:540px;margin:8vh auto;background:white;padding:32px;border:1px solid #d9e1e8;border-radius:16px}h1{margin:0 0 12px}button{border:0;padding:12px 22px;border-radius:8px;cursor:pointer}.approve{background:#113c66;color:#fff}.deny{background:#e8edf2;color:#1c2938}form{display:inline-block;margin:5px}code{background:#f1f4f6;padding:3px}li{margin:8px 0}</style></head><body><main class="card"><h1>Connect ARSTARCOM</h1><p><strong>'+escapeHtml(authorized.clientName)+'</strong> wants access to your ARSTARCOM workspaces.</p><p>Permissions requested:</p><ul>'+grants+'</ul><p>Only grant permissions you understand. Approving the connection does not approve any particular post or publication.</p><p>Redirect destination: <code>'+escapeHtml(new URL(p.redirectUri).origin)+'</code></p><form method="post" action="/oauth/authorize">'+inputs+'<button class="approve" type="submit" name="decision" value="approve">Authorize</button><button class="deny" type="submit" name="decision" value="deny">Cancel</button></form></main></body></html>';
}

export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const candidate = await validate(extract(url.searchParams, url.origin), url.origin);
  if (candidate instanceof NextResponse) return candidate;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.redirect(new URL("/login?next="+encodeURIComponent(url.toString()), url.origin));
  const csrf = randomBytes(32).toString("hex");
  // The registered ChatGPT callback must be permitted for browsers that apply
  // form-action to the cross-origin redirect following consent.
  const formAction = new URL(candidate.params.redirectUri).origin === "https://chatgpt.com"
    ? "'self' https://chatgpt.com"
    : "'self'";
  const response = new NextResponse(consentPage(candidate, csrf), {
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; form-action " + formAction + "; base-uri 'none'; frame-ancestors 'none'" },
  });
  response.cookies.set(COOKIE, csrf, { path: "/oauth/authorize", httpOnly: true, secure: url.protocol === "https:", sameSite: "lax", maxAge: 600 });
  return response;
}

export async function POST(request: NextRequest) {
  const url = new URL(request.url);
  if (request.headers.get("origin") !== url.origin) {
    return NextResponse.json({ error: "invalid_request", error_description: "Same-origin consent required." }, { status: 403 });
  }
  let form: FormData;
  try { form = await request.formData(); } catch { return NextResponse.json({ error: "invalid_request" }, { status: 400 }); }
  const csrf = String(form.get("csrf") ?? "");
  const cookie = request.cookies.get(COOKIE)?.value ?? "";
  if (csrf.length !== 64 || cookie.length !== 64 || !timingSafeEqual(Buffer.from(csrf), Buffer.from(cookie))) {
    return NextResponse.json({ error: "invalid_request", error_description: "Consent expired. Start connection again." }, { status: 403 });
  }
  const formParams = new URLSearchParams();
  for (const key of ["client_id","redirect_uri","response_type","scope","state","resource","code_challenge","code_challenge_method"]) {
    const v = form.get(key);
    if (typeof v === "string") formParams.set(key, v);
  }
  const candidate = await validate(extract(formParams, url.origin), url.origin);
  if (candidate instanceof NextResponse) return candidate;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "login_required" }, { status: 401 });
  const p = candidate.params;
  // A new OAuth grant that can publish must satisfy the same MFA step-up
  // requirement as direct browser publishing when the account has enrolled MFA.
  const publishPermissionRequested = p.scope.split(/\s+/).some(scope =>
    scope === "brandmind:publish" || scope === "brandmind:write"
  );
  if (form.get("decision") === "approve" && publishPermissionRequested &&
      !(await requireVerifiedStepUp())) {
    return NextResponse.json({
      error: "mfa_verification_required",
      error_description: "Complete two-factor verification in BrandMind, then reconnect to approve publishing access.",
    }, { status: 403, headers: { "Cache-Control": "no-store" } });
  }
  const deny = form.get("decision") !== "approve";
  const response = deny
    ? errorRedirect(p.redirectUri, "access_denied", "BrandMind connection not approved.", p.state, url.origin)
    : await (async () => {
      const { code, codeHash, record } = createAuthorizationCode({
        clientId:p.clientId, redirectUri:p.redirectUri, userId:user.id,
        scope:p.scope.split(/\s+/).filter(Boolean).join(" "), resource:p.resource, codeChallenge:p.codeChallenge,
      });
      const admin = createAdminClient();
      const { error } = await admin.from("oauth_authorization_codes").insert({ code_hash: codeHash, ...record });
      if (error) return errorRedirect(p.redirectUri, "server_error", "Unable to create authorization code.", p.state, url.origin);
      const callback = new URL(p.redirectUri);
      callback.searchParams.set("code",code);
      callback.searchParams.set("iss",url.origin);
      if(p.state) callback.searchParams.set("state",p.state);
      return NextResponse.redirect(callback, 303);
    })();
  response.cookies.delete(COOKIE);
  response.headers.set("Cache-Control", "no-store");
  return response;
}
