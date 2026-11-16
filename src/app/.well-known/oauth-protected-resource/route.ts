import { BRANDMIND_OAUTH_SCOPES } from "@/lib/oauth/permissions";
import { NextResponse } from "next/server";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const origin = new URL(request.url).origin;
  return NextResponse.json({
    resource: origin,
    authorization_servers: [origin],
    scopes_supported: BRANDMIND_OAUTH_SCOPES,
    resource_documentation: new URL("/dashboard", origin).toString(),
  }, {
    headers: {
      "Cache-Control": "public, max-age=300",
    },
  });
}
