import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { upsertUserPreferences } from "@/lib/workspaces/preferences-service";

const ALLOWED_EVENTS = new Set([
  "recommendation_shown",
  "recommendation_helpful",
  "recommendation_not_helpful",
  "recommendation_dismissed",
  "recommendation_accepted",
  "recommendation_opt_out",
  "recommendation_opt_in",
  "recommendation_reset",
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
      triggerSignal?: unknown;
      reason?: unknown;
      category?: unknown;
      isFreeOption?: unknown;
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

    // Persist lifecycle state in arstar_cse_recommendations and user preference opt-out/dismissals.
    const admin = createAdminClient();
    const now = new Date().toISOString();
    const recStatus =
      eventType === "recommendation_dismissed"
        ? "dismissed"
        : eventType === "recommendation_accepted" || eventType === "recommendation_helpful"
          ? "accepted"
          : eventType === "activation_milestone" || eventType === "retention_milestone"
            ? "completed"
            : "viewed";

    await admin
      .from("arstar_cse_recommendations")
      .insert({
        workspace_id: workspaceId,
        user_id: userId,
        brand_id: brandId,
        rec_key: targetKey,
        trigger_signal: typeof body.triggerSignal === "string" ? body.triggerSignal.slice(0, 160) : eventType,
        reason: typeof body.reason === "string" ? body.reason.slice(0, 400) : "User action on recommendation",
        category: typeof body.category === "string" ? body.category.slice(0, 60) : "workflow",
        is_free_option: body.isFreeOption !== false,
        status: recStatus,
        viewed_at: now,
        responded_at: eventType === "recommendation_shown" ? null : now,
        completed_at: recStatus === "completed" ? now : null,
        helpfulness:
          eventType === "recommendation_helpful"
            ? true
            : eventType === "recommendation_not_helpful"
              ? false
              : null,
        verified_outcome: recStatus === "completed" ? targetKey : null,
        outcome_recorded_at: recStatus === "completed" ? now : null,
      })
      .then(() => undefined, () => undefined);

    if (eventType === "recommendation_opt_out") {
      await upsertUserPreferences(userId, { workspaceId, cseOptOut: true }).catch(() => undefined);
    } else if (eventType === "recommendation_opt_in") {
      await upsertUserPreferences(userId, { workspaceId, cseOptOut: false }).catch(() => undefined);
    } else if (eventType === "recommendation_reset") {
      await upsertUserPreferences(userId, { workspaceId, cseOptOut: false, dismissedRecKeys: [] }).catch(() => undefined);
    } else if (eventType === "recommendation_dismissed") {
      const { data: existingPrefs } = await admin
        .from("arstar_user_preferences")
        .select("dismissed_rec_keys")
        .eq("user_id", userId)
        .maybeSingle();
      const prevKeys = Array.isArray(existingPrefs?.dismissed_rec_keys) ? existingPrefs.dismissed_rec_keys : [];
      await upsertUserPreferences(userId, {
        workspaceId,
        dismissedRecKeys: [...new Set([...prevKeys, targetKey])],
      }).catch(() => undefined);
    }

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Unable to record feedback." }, { status: 500 });
  }
}
