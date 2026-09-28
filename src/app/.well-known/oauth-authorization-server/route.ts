import { NextResponse } from "next/server";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const origin = new URL(request.url).origin;

  return NextResponse.json({
    issuer: origin,
    authorization_endpoint: new URL("/oauth/authorize", origin).toString(),
    token_endpoint: new URL("/oauth/token", origin).toString(),
    registration_endpoint: new URL("/oauth/register", origin).toString(),
    scopes_supported: ["brandmind:read", "brandmind:write"],
    response_types_supported: ["code"],
    grant_types_supported: ["authorization_code"],
    code_challenge_methods_supported: ["S256"],
    token_endpoint_auth_methods_supported: ["none"],
    service_documentation: new URL("/dashboard", origin).toString(),
  }, {
    headers: {
      "Cache-Control": "public, max-age=300",
    },
  });
}
