import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { IntegrationAuthError, integrationFailure, integrationResponseHeaders, isAllowedBrand, requireIntegrationRead } from "@/lib/integrations/access";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Return only non-secret identifiers; provider tokens never leave the BrandMind backend.
export async function GET(request: Request) {
  try {
    const { workspaces } = await requireIntegrationRead(request);
    const brandId = new URL(request.url).searchParams.get("brandId");
    if (brandId && !isAllowedBrand(workspaces,brandId)) {
      throw new IntegrationAuthError(403, "Brand is outside the authorized BrandMind workspaces.");
    }
    const allowed = [...new Set(workspaces.flatMap(w => w.brands.map(b => b.id)))];
    const selected = brandId ? [brandId] : allowed;
    if (!selected.length) return NextResponse.json({ accounts: [] }, { headers: integrationResponseHeaders });
    const { data, error } = await createAdminClient().from("social_accounts")
      .select("id,brand_id,platform,account_name,username,status")
      .in("brand_id",selected).order("created_at",{ascending:false}).limit(200);
    if(error) throw error;
    return NextResponse.json({ accounts:data ?? [] }, { headers: integrationResponseHeaders });
  } catch(error) { return integrationFailure(error); }
}
