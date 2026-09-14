import { NextResponse } from "next/server";
import {
  getBrandBrainAnalysis,
  getLatestBrandBrainAnalysis,
  reviewBrandBrainAnalysis,
} from "@/lib/brand/brand-brain-persistence";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  try {
    const supabase = await createClient();
    const { data: claimsData, error: claimsError } = await supabase.auth.getClaims();
    if (claimsError || !claimsData?.claims?.sub) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    const url = new URL(request.url);
    const brandId = url.searchParams.get("brandId");
    const analysisId = url.searchParams.get("analysisId");
    if (!brandId) return NextResponse.json({ error: "brandId is required." }, { status: 400 });
    const result = analysisId ? await getBrandBrainAnalysis(brandId, analysisId) : await getLatestBrandBrainAnalysis(brandId);
    if (!result) return NextResponse.json({ error: "No pending Brand Brain analysis." }, { status: 404 });
    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to load Brand Brain review." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const { data: claimsData, error: claimsError } = await supabase.auth.getClaims();
    if (claimsError || !claimsData?.claims?.sub) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    const body = await request.json() as {
      brandId?: string;
      analysisId?: string;
      profile?: Record<string, unknown>;
      identity?: Record<string, unknown>;
      knowledge?: Array<{ title: string; knowledgeType: string; content: string }>;
    };
    if (!body.brandId || !body.analysisId) return NextResponse.json({ error: "brandId and analysisId are required." }, { status: 400 });
    if (!body.profile || !body.identity || !Array.isArray(body.knowledge)) return NextResponse.json({ error: "profile, identity and knowledge are required." }, { status: 400 });
    await reviewBrandBrainAnalysis(body.brandId, body.analysisId, {
      profile: body.profile,
      identity: body.identity,
      knowledge: body.knowledge,
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to save Brand Brain review." }, { status: 500 });
  }
}
