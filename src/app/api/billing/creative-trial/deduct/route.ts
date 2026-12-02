import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { deductCreativeTrialUse } from "@/lib/billing/entitlements";

export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin || request.headers.get("sec-fetch-site") === "cross-site") {
    return NextResponse.json({ error: "Invalid origin." }, { status: 403 });
  }
  const supabase = await createClient();
  const { data: claims, error: authError } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (authError || !userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

  const { data: membership } = await supabase
    .from("workspace_members")
    .select("workspace_id,role")
    .eq("user_id", userId)
    .maybeSingle();
  if (!membership) return NextResponse.json({ error: "No workspace access." }, { status: 403 });

  const result = await deductCreativeTrialUse(membership.workspace_id);
  if (!result.success) {
    return NextResponse.json({ error: "No creative trial uses remaining." }, { status: 403 });
  }
  return NextResponse.json({ success: true, remainingUses: result.remainingUses });
}
