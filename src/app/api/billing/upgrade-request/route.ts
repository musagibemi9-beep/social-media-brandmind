import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { normalizePlanKey, visiblePlan } from "@/lib/billing/plans";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const REQUEST_TYPES = new Set(["upgrade", "storage_package", "extension", "custom_plan", "trial"]);

export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: claims, error: authError } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (authError || !userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

  let input: { workspaceId?: unknown; planKey?: unknown; requestType?: unknown; requestedUnits?: unknown; notes?: unknown };
  try {
    const raw = await request.text();
    if (raw.length > 2000) return NextResponse.json({ error: "Request too large." }, { status: 413 });
    input = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const normalizedKey = typeof input.planKey === "string" ? normalizePlanKey(input.planKey) : null;
  if (
    typeof input.workspaceId !== "string" ||
    !UUID.test(input.workspaceId) ||
    !normalizedKey ||
    !["pro", "plus", "custom"].includes(normalizedKey) ||
    !visiblePlan(normalizedKey)
  ) {
    return NextResponse.json({ error: "Select an available account plan." }, { status: 400 });
  }

  const { data: workspace, error: workspaceError } = await supabase
    .from("workspaces")
    .select("id,owner_id")
    .eq("id", input.workspaceId)
    .maybeSingle();
  if (workspaceError || !workspace || workspace.owner_id!==userId) {
    return NextResponse.json({ error: "Only the workspace owner can request a paid plan." }, { status: 403 });
  }

  const requestType = typeof input.requestType === "string" && REQUEST_TYPES.has(input.requestType)
    ? input.requestType
    : "upgrade";
  const requestedUnits = typeof input.requestedUnits === "number" && Number.isInteger(input.requestedUnits) && input.requestedUnits > 0
    ? input.requestedUnits
    : null;
  const notes = typeof input.notes === "string" && input.notes.trim() ? input.notes.trim().slice(0, 500) : null;

  const { error } = await supabase.from("brandmind_upgrade_requests").upsert(
    {
      workspace_id: workspace.id,
      user_id: userId,
      plan_key: normalizedKey,
      request_type: requestType,
      requested_units: requestedUnits,
      notes,
      status: "pending",
      updated_at: new Date().toISOString(),
    },
    { onConflict: "workspace_id,user_id,plan_key", ignoreDuplicates: false },
  );
  if (error) return NextResponse.json({ error: "Could not record your interest. Please try again." }, { status: 503 });

  return NextResponse.json(
    {
      ok: true,
      status: "recorded",
      planKey: normalizedKey,
      message: "Upgrade interest recorded for admin review. No payment has been taken; checkout awaits approved merchant setup.",
    },
    { status: 202 },
  );
}
