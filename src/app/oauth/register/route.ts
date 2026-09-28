import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { createAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const redirectUris = Array.isArray(body?.redirect_uris)
      ? body.redirect_uris.filter((value: unknown): value is string => typeof value === "string")
      : [];

    if (!redirectUris.length) {
      return NextResponse.json({ error: "invalid_redirect_uri", error_description: "At least one redirect_uris value is required." }, { status: 400 });
    }

    for (const redirectUri of redirectUris) {
      const parsed = new URL(redirectUri);
      if (parsed.protocol !== "https:" && parsed.hostname !== "localhost" && parsed.hostname !== "127.0.0.1") {
        return NextResponse.json({ error: "invalid_redirect_uri", error_description: "Redirect URIs must use HTTPS or localhost." }, { status: 400 });
      }
    }

    const clientId = "bm_" + randomUUID().replaceAll("-", "");
    const admin = createAdminClient();
    const { error } = await admin.from("oauth_clients").insert({
      client_id: clientId,
      client_name: typeof body?.client_name === "string" ? body.client_name.slice(0, 200) : "OAuth Client",
      redirect_uris: redirectUris,
      token_endpoint_auth_method: "none",
    });

    if (error) {
      return NextResponse.json({ error: "server_error", error_description: error.message }, { status: 500 });
    }

    return NextResponse.json({
      client_id: clientId,
      client_id_issued_at: Math.floor(Date.now() / 1000),
      client_secret_expires_at: 0,
      redirect_uris: redirectUris,
      client_name: typeof body?.client_name === "string" ? body.client_name : "OAuth Client",
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: "none",
    }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  }
}
