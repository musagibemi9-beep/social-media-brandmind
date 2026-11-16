import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { parseDraftInput } from "@/lib/integrations/draft-input";
import { IntegrationAuthError, integrationFailure, integrationResponseHeaders, isAllowedBrand, requireIntegrationScope } from "@/lib/integrations/access";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Create a draft only. This endpoint cannot schedule, approve or publish content. */
export async function POST(request: Request) {
  try {
    if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
      return NextResponse.json({ error: "Content-Type must be application/json." }, { status: 415, headers: integrationResponseHeaders });
    }
    const { userId, workspaces } = await requireIntegrationScope(request, "brandmind:drafts");
    const raw = await request.text();
    if (raw.length > 50000) return NextResponse.json({ error: "Draft request is too large." }, { status: 413, headers: integrationResponseHeaders });
    let body: unknown;
    try { body = JSON.parse(raw); } catch {
      return NextResponse.json({ error: "Invalid JSON." }, { status: 400, headers: integrationResponseHeaders });
    }
    const parsed = parseDraftInput(body);
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400, headers: integrationResponseHeaders });
    if (!isAllowedBrand(workspaces, parsed.value.brandId)) {
      throw new IntegrationAuthError(403, "Brand is outside the authorized BrandMind workspaces.");
    }
    const data = parsed.value;
    const { data: row, error } = await createAdminClient().from("content_items").insert({
      brand_id: data.brandId,
      created_by: userId,
      title: data.title,
      caption: data.caption,
      hashtags: data.hashtags,
      objective: data.objective,
      media_urls: data.mediaUrls,
      source_url: data.sourceUrl,
      platform: "multi-platform",
      format: "social-post",
      status: "draft",
    }).select("id,brand_id,title,caption,hashtags,status,created_at").single();
    if (error) throw error;
    return NextResponse.json({ item: row, published: false, scheduled: false }, {
      status: 201, headers: integrationResponseHeaders,
    });
  } catch(error) { return integrationFailure(error); }
}
