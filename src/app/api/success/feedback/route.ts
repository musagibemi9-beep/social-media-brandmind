import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

const ALLOWED_EVENTS = new Set([
  "recommendation_shown",
  "recommendation_helpful",
  "recommendation_not_helpful",
  "recommendation_dismissed",
  "activation_milestone",
  "retention_milestone",
]);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const { data: claims, error: authError } = await supabase.auth.getClaims();
    const userId = claims?.claims?.sub;
    if (authError || !userId) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }

    const body = (await request.json().catch(() => ({}))) as {
      workspaceId?: unknown;
      brandId?: unknown;
      eventType?: unknown;
      targetKey?: unknown;
      payload?: unknown;
    };

    const workspaceId = typeof body.workspaceId === "string" ? body.workspaceId : "";
    const brandId = typeof body.brandId === "string" && UUID.test(body.brandId) ? body.brandId : null;
    const eventType = typeof body.eventType === "string" ? body.eventType : "";
    const targetKey = typeof body.targetKey === "string" ? body.targetKey.trim().slice(0, 120) : "";

    if (!UUID.test(workspaceId) || !ALLOWED_EVENTS.has(eventType) || !targetKey) {
      return NextResponse.json({ error: "Valid workspaceId, eventType, and targetKey are required." }, { status: 400 });
    }

    const { data: member } = await supabase
      .from("workspace_members")
      .select("workspace_id")
      .eq("workspace_id", workspaceId)
      .eq("user_id", userId)
      .maybeSingle();

    if (!member) {
      return NextResponse.json({ error: "Workspace access denied." }, { status: 403 });
    }

    const payload =
      body.payload && typeof body.payload === "object" && !Array.isArray(body.payload)
        ? body.payload
        : {};

    const { error } = await supabase.from("arstar_customer_success_events").insert({
      workspace_id: workspaceId,
      brand_id: brandId,
      user_id: userId,
      event_type: eventType,
      target_key: targetKey,
      is_synthetic: false,
      payload,
    });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 503 });
    }

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Unable to record feedback." }, { status: 500 });
  }
}
