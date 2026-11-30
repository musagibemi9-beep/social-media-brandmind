import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { saveSocialAccount } from "@/lib/social/social-account-persistence";

export async function POST(request: Request) {
  try {
    const body = await request.json() as { brandId?: string; identifier?: string; appPassword?: string; service?: string };
    const brandId = body.brandId?.trim();
    const identifier = body.identifier?.trim();
    const appPassword = body.appPassword?.trim();
    const service = (body.service?.trim() || "https://bsky.social").replace(/\/$/, "");

    if (!brandId || !identifier || !appPassword) return NextResponse.json({ error: "Brand, Bluesky handle/email, and app password are required." }, { status: 400 });
    if (!/^https:\/\//.test(service)) return NextResponse.json({ error: "Bluesky service must be an HTTPS URL." }, { status: 400 });

    const supabase = await createClient();
    const { data: claimsData, error: claimsError } = await supabase.auth.getClaims();
    if (claimsError || !claimsData?.claims?.sub) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

    const { data: brand } = await supabase.from("brands").select("id, workspace_id, status").eq("id", brandId).maybeSingle();
    if (!brand || brand.status === "archived") return NextResponse.json({ error: "Brand not found." }, { status: 404 });
    const { data: membership } = await supabase.from("workspace_members").select("workspace_id").eq("workspace_id", brand.workspace_id).eq("user_id", claimsData.claims.sub).maybeSingle();
    if (!membership) return NextResponse.json({ error: "Brand access denied." }, { status: 403 });

    const response = await fetch(service + "/xrpc/com.atproto.server.createSession", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ identifier, password: appPassword }),
      cache: "no-store",
      signal: AbortSignal.timeout(12_000),
    });
    const data = await response.json().catch(() => ({})) as Record<string, unknown>;
    if (!response.ok || typeof data.accessJwt !== "string" || typeof data.refreshJwt !== "string" || typeof data.did !== "string") {
      return NextResponse.json({ error: typeof data.message === "string" ? data.message : "Bluesky connection failed." }, { status: 400 });
    }

    await saveSocialAccount({
      brandId,
      platform: "bluesky",
      providerAccountId: data.did,
      accountName: typeof data.displayName === "string" ? data.displayName : identifier,
      username: typeof data.handle === "string" ? data.handle : identifier,
      profileUrl: typeof data.handle === "string" ? "https://bsky.app/profile/" + data.handle : null,
      accessToken: data.accessJwt,
      refreshToken: data.refreshJwt,
      scopes: ["atproto"],
      metadata: { provider: "bluesky", service, identifier },
    });

    return NextResponse.json({ connected: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Bluesky connection failed.";
    return NextResponse.json({ error: message }, { status: /limit reached/i.test(message) ? 409 : 400 });
  }
}
