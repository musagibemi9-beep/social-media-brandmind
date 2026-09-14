import { NextResponse } from "next/server";
import { analyzeBrandForAutoSetup } from "@/lib/brand/brand-brain-auto-setup";
import { saveBrandBrainAnalysis } from "@/lib/brand/brand-brain-persistence";
import { getDiscoveryAnalysisMaterial } from "@/lib/brand/brand-discovery-service";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const { data: claimsData, error: claimsError } = await supabase.auth.getClaims();
    if (claimsError || !claimsData?.claims?.sub) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    const body = await request.json() as { brandId?: string; runId?: string };
    if (!body.brandId) return NextResponse.json({ error: "brandId is required." }, { status: 400 });
    const material = await getDiscoveryAnalysisMaterial(body.brandId, body.runId);
    const result = await analyzeBrandForAutoSetup(body.brandId, material.sourceMaterial);
    const saved = await saveBrandBrainAnalysis(body.brandId, material.sourceMaterial, result);
    return NextResponse.json(saved);
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Automatic Brand Intelligence failed." }, { status: 500 });
  }
}
