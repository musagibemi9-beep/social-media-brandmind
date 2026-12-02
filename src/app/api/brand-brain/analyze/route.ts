import { NextResponse } from "next/server";
import { normalizeBrandBrainAutoSetup } from "@/lib/brand/brand-brain-auto-setup";
import { saveBrandBrainAnalysis } from "@/lib/brand/brand-brain-persistence";
import { consumeWorkspaceAiAction } from "@/lib/billing/workspace-usage";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const { data: claimsData, error: claimsError } = await supabase.auth.getClaims();
    if (claimsError || !claimsData?.claims?.sub) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }

    const body = await request.json() as { brandId?: string; sourceMaterial?: string; result?: unknown };
    if (typeof body.brandId !== "string" || !body.brandId.trim()) {
      return NextResponse.json({ error: "brandId is required." }, { status: 400 });
    }
    if (typeof body.sourceMaterial !== "string" || !body.sourceMaterial.trim()) {
      return NextResponse.json({ error: "sourceMaterial is required." }, { status: 400 });
    }
    if (!body.result || typeof body.result !== "object") {
      return NextResponse.json({
        error: "Local Brand Brain analysis is required. Run the browser-local AI before saving.",
      }, { status: 400 });
    }

    const { data: brandRow, error: brandLookupError } = await supabase
      .from("brands")
      .select("workspace_id,status")
      .eq("id", body.brandId)
      .maybeSingle();
    if (brandLookupError) {
      return NextResponse.json({ error: "Unable to verify brand workspace." }, { status: 503 });
    }
    if (!brandRow || brandRow.status === "archived") {
      return NextResponse.json({ error: "Brand not found or archived." }, { status: 404 });
    }

    // Server-side metering for persisted Brand Brain synthesis runs (free 50/mo starter included).
    const quota = await consumeWorkspaceAiAction(brandRow.workspace_id, 1);
    if (!quota.ok) {
      return NextResponse.json(
        { error: quota.message, code: quota.reason === "limit_reached" ? "AI_QUOTA_REACHED" : "AI_QUOTA_UNAVAILABLE" },
        { status: quota.reason === "limit_reached" ? 429 : 503 },
      );
    }

    const result = normalizeBrandBrainAutoSetup(body.result);
    const saved = await saveBrandBrainAnalysis(body.brandId, body.sourceMaterial.slice(0, 30000), result);
    return NextResponse.json(saved);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Brand analysis could not be saved.";
    const status = message.includes("Authentication required") ? 401
      : message.includes("Brand not found") ? 404
        : message.includes("access denied") ? 403
          : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
