import { NextResponse } from "next/server";
import { getMcpCalendar } from "@/lib/mcp/product-actions";
import { integrationFailure, integrationResponseHeaders, IntegrationAuthError, isAllowedBrand, requireIntegrationRead, safeLimit } from "@/lib/integrations/access";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function normalizedDate(value: string | null) {
  if (value === null) return undefined;
  if (value.length > 40 || !/^\d{4}-\d{2}-\d{2}T/.test(value) || !Number.isFinite(Date.parse(value))) return null;
  return new Date(value).toISOString();
}

export async function GET(request: Request) {
  try {
    const { userId, workspaces } = await requireIntegrationRead(request);
    const url = new URL(request.url);
    const brandId = url.searchParams.get("brandId");
    if (brandId && !isAllowedBrand(workspaces, brandId)) {
      throw new IntegrationAuthError(403, "The requested brand is outside your BrandMind workspaces.");
    }
    const start = normalizedDate(url.searchParams.get("start"));
    const end = normalizedDate(url.searchParams.get("end"));
    if (start === null || end === null || (start && end && Date.parse(start) > Date.parse(end))) {
      return NextResponse.json({ error: "Invalid date range." }, { status: 400, headers: integrationResponseHeaders });
    }
    const data = await getMcpCalendar(userId, {
      brandId: brandId || undefined,
      start: start || undefined,
      end: end || undefined,
      limit: safeLimit(url.searchParams.get("limit"), 50, 100),
    });
    return NextResponse.json(data, { headers: integrationResponseHeaders });
  } catch (error) {
    return integrationFailure(error);
  }
}
