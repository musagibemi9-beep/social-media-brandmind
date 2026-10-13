import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const maxDuration = 60;

type LearningEvent = {
  id: string;
  brand_id: string;
  event_type: string;
  metadata: Record<string, unknown> | null;
  created_at: string;
};

function increment(target: Record<string, number>, key: unknown) {
  if (typeof key !== "string" || !key.trim()) return;
  const normalized = key.trim().slice(0, 80);
  target[normalized] = (target[normalized] ?? 0) + 1;
}

function mergeCounts(
  existing: Record<string, unknown> | null,
  incoming: Record<string, number>,
): Record<string, number> {
  const merged: Record<string, number> = {};
  for (const [key, value] of Object.entries(existing ?? {})) {
    if (typeof value === "number" && Number.isFinite(value) && value >= 0) merged[key] = value;
  }
  for (const [key, value] of Object.entries(incoming)) merged[key] = (merged[key] ?? 0) + value;
  return merged;
}

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return NextResponse.json({ error: "CRON_SECRET is not configured." }, { status: 503 });
  }
  if (request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  try {
    const supabase = createAdminClient();
    const { data: events, error: eventsError } = await supabase
      .from("brandmind_learning_events")
      .select("id, brand_id, event_type, metadata, created_at")
      .is("processed_at", null)
      .order("created_at", { ascending: true })
      .limit(200);

    if (eventsError) throw new Error("Unable to load pending learning events.");
    const pending = (events ?? []) as LearningEvent[];
    if (pending.length === 0) {
      return NextResponse.json({ ok: true, processed: 0, brandsUpdated: 0 });
    }

    const byBrand = new Map<string, LearningEvent[]>();
    for (const event of pending) {
      const group = byBrand.get(event.brand_id) ?? [];
      group.push(event);
      byBrand.set(event.brand_id, group);
    }

    const processedIds: string[] = [];
    for (const [brandId, brandEvents] of byBrand) {
      const { data: current, error: profileError } = await supabase
        .from("brandmind_learning_profiles")
        .select("event_counts, feedback_category_counts, platform_counts, last_event_at")
        .eq("brand_id", brandId)
        .maybeSingle();
      if (profileError) throw new Error("Unable to load a brand learning profile.");

      const eventCounts: Record<string, number> = {};
      const categoryCounts: Record<string, number> = {};
      const platformCounts: Record<string, number> = {};
      for (const event of brandEvents) {
        increment(eventCounts, event.event_type);
        const metadata = event.metadata ?? {};
        increment(categoryCounts, metadata.feedbackCategory);
        increment(platformCounts, metadata.platform);
      }

      const lastEventAt = brandEvents.reduce(
        (latest, event) => event.created_at > latest ? event.created_at : latest,
        current?.last_event_at ?? "",
      );
      const { error: upsertError } = await supabase
        .from("brandmind_learning_profiles")
        .upsert({
          brand_id: brandId,
          event_counts: mergeCounts(current?.event_counts as Record<string, unknown> | null, eventCounts),
          feedback_category_counts: mergeCounts(
            current?.feedback_category_counts as Record<string, unknown> | null,
            categoryCounts,
          ),
          platform_counts: mergeCounts(current?.platform_counts as Record<string, unknown> | null, platformCounts),
          last_event_at: lastEventAt || null,
          updated_at: new Date().toISOString(),
        }, { onConflict: "brand_id" });
      if (upsertError) throw new Error("Unable to save a brand learning profile.");
      processedIds.push(...brandEvents.map((event) => event.id));
    }

    const { error: markError } = await supabase
      .from("brandmind_learning_events")
      .update({ processed_at: new Date().toISOString() })
      .in("id", processedIds);
    if (markError) throw new Error("Unable to mark learning events as processed.");

    return NextResponse.json({
      ok: true,
      processed: processedIds.length,
      brandsUpdated: byBrand.size,
    });
  } catch {
    return NextResponse.json({ error: "BrandMind learning cycle failed; pending events were retained for retry." }, { status: 500 });
  }
}
