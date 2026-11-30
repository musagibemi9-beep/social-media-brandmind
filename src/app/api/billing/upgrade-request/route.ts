import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { normalizePlanKey, visiblePlan } from "@/lib/billing/plans";
import { STORAGE_PACKAGES } from "@/lib/billing/arstarcom-offers";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const REQUEST_TYPES = new Set(["upgrade", "storage_package", "extension", "custom_plan", "trial"]);
const EXTENSION_KEYS = new Map<string, { label: string; defaultUnits: number }>([
  ["ext_brands", { label: "Additional Brands", defaultUnits: 2 }],
  ["ext_social_accounts", { label: "Additional Social Accounts", defaultUnits: 5 }],
  ["ext_publications", { label: "Additional Monthly Publications", defaultUnits: 150 }],
  ["ext_team_members", { label: "Additional Team Seats", defaultUnits: 3 }],
  ["ext_ai_actions", { label: "Additional AI Actions", defaultUnits: 200 }],
  ["ext_campaigns", { label: "Campaigns Add-on", defaultUnits: 5 }],
  ["ext_recurring_workflows", { label: "Recurring Workflows Add-on", defaultUnits: 5 }],
  ["ext_bulk_design", { label: "Bulk Design Add-on", defaultUnits: 1 }],
  ["ext_crm", { label: "CRM Automation Add-on", defaultUnits: 1 }],
  ["ext_conversion_analytics", { label: "Conversion Analytics Add-on", defaultUnits: 1 }],
]);

export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin || request.headers.get("sec-fetch-site") === "cross-site") {
    return NextResponse.json({ error: "Invalid origin." }, { status: 403 });
  }
  const supabase = await createClient();
  const { data: claims, error: authError } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (authError || !userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

  let input: {
    workspaceId?: unknown;
    planKey?: unknown;
    requestType?: unknown;
    requestKey?: unknown;
    requestedUnits?: unknown;
    notes?: unknown;
  };
  try {
    const raw = await request.text();
    if (raw.length > 2500) return NextResponse.json({ error: "Request too large." }, { status: 413 });
    input = JSON.parse(raw);
    if (!input || typeof input !== "object" || Array.isArray(input)) throw Error("Invalid request");
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  if (typeof input.workspaceId !== "string" || !UUID.test(input.workspaceId)) {
    return NextResponse.json({ error: "Valid workspaceId is required." }, { status: 400 });
  }

  const requestType =
    typeof input.requestType === "string" && REQUEST_TYPES.has(input.requestType)
      ? input.requestType
      : "upgrade";

  const { data: workspace, error: workspaceError } = await supabase
    .from("workspaces")
    .select("id,owner_id")
    .eq("id", input.workspaceId)
    .maybeSingle();
  if (workspaceError || !workspace || workspace.owner_id !== userId) {
    return NextResponse.json({ error: "Only the workspace owner can submit billing requests." }, { status: 403 });
  }

  const admin = createAdminClient();
  const { data: currentSub, error: subscriptionError } = await admin
    .from("brandmind_workspace_subscriptions")
    .select("plan_key")
    .eq("workspace_id", workspace.id)
    .maybeSingle();
  if (subscriptionError) return NextResponse.json({ error: "Unable to verify your current plan." }, { status: 503 });
  const currentPlanKey = normalizePlanKey(currentSub?.plan_key ?? "free") ?? (currentSub?.plan_key === "reseller" ? "reseller" : null);
  if (!currentPlanKey) return NextResponse.json({ error: "Unable to verify your current plan." }, { status: 503 });

  let effectivePlanKey: string = currentPlanKey;
  let requestKey: string;
  let requestedUnits: number | null =
    typeof input.requestedUnits === "number" && Number.isInteger(input.requestedUnits) && input.requestedUnits > 0
      ? Math.min(input.requestedUnits, 500_000)
      : null;

  if (requestType === "storage_package") {
    const packKey = typeof input.requestKey === "string" ? input.requestKey.trim() : "";
    const pkg = STORAGE_PACKAGES.find((p) => p.key === packKey);
    if (!pkg) {
      return NextResponse.json({ error: "Select a valid storage package." }, { status: 400 });
    }
    requestKey = pkg.key;
    requestedUnits = pkg.storageMiB;
  } else if (requestType === "extension") {
    const extKey = typeof input.requestKey === "string" ? input.requestKey.trim() : "";
    const meta = EXTENSION_KEYS.get(extKey);
    if (!meta) {
      return NextResponse.json({ error: "Select a valid capacity or feature add-on." }, { status: 400 });
    }
    requestKey = extKey;
    if (input.requestedUnits !== undefined && input.requestedUnits !== meta.defaultUnits) {
      return NextResponse.json({ error: "Select the listed add-on quantity." }, { status: 400 });
    }
    requestedUnits = meta.defaultUnits;
  } else {
    const normalizedKey = typeof input.planKey === "string" ? normalizePlanKey(input.planKey) : null;
    if (!normalizedKey || !["pro", "plus", "custom"].includes(normalizedKey) || !visiblePlan(normalizedKey)) {
      return NextResponse.json({ error: "Select an available account plan." }, { status: 400 });
    }
    effectivePlanKey = normalizedKey;
    requestKey = normalizedKey;
  }

  const notes = typeof input.notes === "string" && input.notes.trim() ? input.notes.trim().slice(0, 500) : null;
  const nowIso = new Date().toISOString();

  // Check if there is an existing pending request for the exact same (workspace, user, requestType, requestKey)
  const { data: existingPending, error: lookupError } = await admin
    .from("brandmind_upgrade_requests")
    .select("id")
    .eq("workspace_id", workspace.id)
    .eq("user_id", userId)
    .eq("request_type", requestType)
    .eq("request_key", requestKey)
    .eq("status", "pending")
    .maybeSingle();

  if (lookupError) {
    return NextResponse.json({ error: "Could not verify existing billing requests. Please try again." }, { status: 503 });
  }

  let writeError: { message?: string } | null = null;
  if (existingPending?.id) {
    const { data: updated, error } = await admin
      .from("brandmind_upgrade_requests")
      .update({
        plan_key: effectivePlanKey,
        current_plan_key: currentPlanKey,
        requested_units: requestedUnits,
        notes,
        progress_stage: "submitted",
        updated_at: nowIso,
      })
      .eq("id", existingPending.id)
      .eq("workspace_id", workspace.id)
      .eq("user_id", userId)
      .eq("status", "pending")
      .select("id")
      .maybeSingle();
    if (!error && !updated) return NextResponse.json({ error: "This request has already been reviewed. Refresh billing." }, { status: 409 });
    writeError = error;
  } else {
    const { error } = await admin.from("brandmind_upgrade_requests").insert({
      workspace_id: workspace.id,
      user_id: userId,
      plan_key: effectivePlanKey,
      current_plan_key: currentPlanKey,
      request_type: requestType,
      request_key: requestKey,
      requested_units: requestedUnits,
      notes,
      status: "pending",
      progress_stage: "submitted",
      updated_at: nowIso,
    });
    if (error?.code === "23505") return NextResponse.json({ error: "A matching request already exists. Refresh billing." }, { status: 409 });
    writeError = error;
  }

  if (writeError) {
    return NextResponse.json({ error: "Could not record your request. Please try again." }, { status: 503 });
  }

  const descriptor =
    requestType === "storage_package"
      ? "Standalone storage pack request recorded; your current plan stays unchanged. No payment has been taken."
      : requestType === "extension"
        ? "Standalone add-on request recorded while retaining your current plan. No payment has been taken."
        : "Upgrade interest recorded for admin review. No payment has been taken; checkout awaits approved merchant setup.";

  return NextResponse.json(
    {
      ok: true,
      status: "recorded",
      requestType,
      requestKey,
      planKey: effectivePlanKey,
      currentPlanKey,
      progressStage: "submitted",
      message: descriptor,
    },
    { status: 202 },
  );
}
