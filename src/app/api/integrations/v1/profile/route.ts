import { NextResponse } from "next/server";
import { integrationFailure, integrationResponseHeaders, requireIntegrationRead } from "@/lib/integrations/access";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Read-only OAuth resource: no social provider credentials or other tenants' data are returned.
export async function GET(request: Request) {
  try {
    const { workspaces } = await requireIntegrationRead(request);
    return NextResponse.json({
      service: "BrandMind",
      version: "v1",
      workspaces: workspaces.map(workspace => ({
        id: workspace.id,
        name: workspace.name,
        role: workspace.role,
        brands: workspace.brands.map(brand => ({
          id: brand.id, name: brand.name, slug: brand.slug, status: brand.status, websiteUrl: brand.website_url,
        })),
      })),
    }, { headers: integrationResponseHeaders });
  } catch (error) {
    return integrationFailure(error);
  }
}
