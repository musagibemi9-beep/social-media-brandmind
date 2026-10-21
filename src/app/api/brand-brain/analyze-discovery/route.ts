import { NextResponse } from "next/server";
import { getDiscoveryAnalysisMaterial } from "@/lib/brand/brand-discovery-service";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const { data: claimsData, error: claimsError } = await supabase.auth.getClaims();
    if (claimsError || !claimsData?.claims?.sub) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }

    const body = await request.json() as { brandId?: string; runId?: string };
    if (typeof body.brandId !== "string" || !body.brandId.trim()) {
      return NextResponse.json({ error: "brandId is required." }, { status: 400 });
    }

    // Website discovery gathers source material; all language-model inference runs in the visitor's browser.
    const material = await getDiscoveryAnalysisMaterial(body.brandId, body.runId);
    return NextResponse.json({ sourceMaterial: material.sourceMaterial });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to load website intelligence material.";
    const status = message.includes("Authentication required") ? 401
      : message.includes("Brand not found") ? 404
        : message.includes("access denied") ? 403
          : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
