import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { integrationFailure, integrationResponseHeaders, isAllowedBrand, requireIntegrationRead, safeLimit, IntegrationAuthError } from "@/lib/integrations/access";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const STATUSES = new Set(["draft", "approved", "scheduled", "published", "failed", "archived"]);

// The API intentionally exposes only a small, read-only projection of content.
export async function GET(request: Request) {
  try {
    const { workspaces } = await requireIntegrationRead(request);
    const url = new URL(request.url);
    const brandId = url.searchParams.get("brandId");
    const status = url.searchParams.get("status");
    if (brandId && !isAllowedBrand(workspaces, brandId)) {
      throw new IntegrationAuthError(403, "The requested brand is outside your BrandMind workspaces.");
    }
    if (status && !STATUSES.has(status)) {
      return NextResponse.json({ error: "Unsupported content status." }, { status: 400, headers: integrationResponseHeaders });
    }
    const allowed = [...new Set(workspaces.flatMap(workspace => workspace.brands.map(brand => brand.id)))];
    const selected = brandId ? [brandId] : allowed;
    if (!selected.length) return NextResponse.json({ items: [] }, { headers: integrationResponseHeaders });

    let query = createAdminClient().from("content_items")
      .select("id,brand_id,title,caption,hashtags,platform,format,status,scheduled_at,published_at,created_at,updated_at")
      .in("brand_id", selected)
      .order("updated_at", { ascending: false })
      .limit(safeLimit(url.searchParams.get("limit")));
    if (status) query = query.eq("status", status);
    const { data, error } = await query;
    if (error) throw error;
    return NextResponse.json({ items: data ?? [] }, { headers: integrationResponseHeaders });
  } catch (error) {
    return integrationFailure(error);
  }
}
