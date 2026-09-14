import { NextResponse } from "next/server";
import { analyzeBrandForAutoSetup } from "@/lib/brand/brand-brain-auto-setup";
import { saveBrandBrainAnalysis } from "@/lib/brand/brand-brain-persistence";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const { data: claimsData, error: claimsError } = await supabase.auth.getClaims();
    if (claimsError || !claimsData?.claims?.sub) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    const body = await request.json() as { brandId?: string; sourceMaterial?: string };
    if (!body.brandId) return NextResponse.json({ error: "brandId is required." }, { status: 400 });
    if (!body.sourceMaterial?.trim()) return NextResponse.json({ error: "sourceMaterial is required." }, { status: 400 });
    const sourceMaterial = body.sourceMaterial.slice(0, 30000);
    const result = await analyzeBrandForAutoSetup(body.brandId, sourceMaterial);
    const saved = await saveBrandBrainAnalysis(body.brandId, sourceMaterial, result);
    return NextResponse.json(saved);
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Brand analysis failed." }, { status: 500 });
  }
}
