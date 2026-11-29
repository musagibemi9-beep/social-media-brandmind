import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const LOCKED_PARENT_STATUSES = new Set(["published", "partial", "publishing", "failed", "needs_review"]);
const EDITABLE_STATUSES = new Set(["draft", "approved", "scheduled", "archived"]);

export async function PATCH(request: Request, { params }: { params: Promise<{ contentId: string }> }) {
  try {
    const supabase = await createClient();
    const { data: claims, error: authError } = await supabase.auth.getClaims();
    if (authError || !claims?.claims?.sub) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }
    const { contentId } = await params;
    if (!UUID.test(contentId)) {
      return NextResponse.json({ error: "Invalid contentId." }, { status: 400 });
    }

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json({ error: "Invalid request payload." }, { status: 400 });
    }

    const { data: previous, error: previousError } = await supabase
      .from("content_items")
      .select("id,brand_id,status")
      .eq("id", contentId)
      .maybeSingle();
    if (previousError) throw new Error(previousError.message);
    if (!previous) return NextResponse.json({ error: "Content not found." }, { status: 404 });

    if ("published_at" in body || "provider_post_ids" in body) {
      return NextResponse.json(
        { error: "Publication timestamps and provider post IDs are system-managed.", code: "IMMUTABLE_PUBLISHING_FIELDS" },
        { status: 409 },
      );
    }
    if ("brand_id" in body && body.brand_id !== previous.brand_id) {
      return NextResponse.json(
        { error: "Copy the post into the other brand instead of moving the original." },
        { status: 409 },
      );
    }

    const { data: historical, error: historyError } = await supabase
      .from("content_targets")
      .select("id")
      .eq("content_id", previous.id)
      .or("status.neq.queued,provider_post_id.not.is.null,published_at.not.is.null")
      .limit(1);
    if (historyError) {
      return NextResponse.json({ error: "Unable to verify publication history." }, { status: 500 });
    }
    if (historical?.length || LOCKED_PARENT_STATUSES.has(previous.status)) {
      return NextResponse.json(
        { error: "This post has publishing history. Create a copy to edit it.", code: "CONTENT_HISTORY_LOCKED" },
        { status: 409 },
      );
    }

    if ("status" in body && (typeof body.status !== "string" || !EDITABLE_STATUSES.has(body.status))) {
      return NextResponse.json(
        { error: "Status can only be updated to draft, approved, scheduled, or archived." },
        { status: 400 },
      );
    }

    const allowed = [
      "title",
      "caption",
      "hashtags",
      "platform",
      "format",
      "objective",
      "source_content",
      "source_url",
      "ai_rationale",
      "media_urls",
      "status",
      "scheduled_at",
    ] as const;
    const update: Record<string, unknown> = {};
    for (const key of allowed) {
      if (key in body) update[key] = body[key];
    }
    if (!Object.keys(update).length) {
      return NextResponse.json({ error: "No editable fields provided." }, { status: 400 });
    }

    const { data, error } = await supabase
      .from("content_items")
      .update(update)
      .eq("id", contentId)
      .eq("brand_id", previous.brand_id)
      .eq("status", previous.status)
      .select("*")
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) {
      return NextResponse.json({ error: "This post changed. Refresh before editing." }, { status: 409 });
    }
    return NextResponse.json({ item: data });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to update content.";
    return NextResponse.json({ error: message }, { status: message.includes("Authentication") ? 401 : 500 });
  }
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ contentId: string }> }) {
  try {
    const supabase = await createClient();
    const { data: claims, error: authError } = await supabase.auth.getClaims();
    if (authError || !claims?.claims?.sub) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }
    const { contentId } = await params;
    if (!UUID.test(contentId)) {
      return NextResponse.json({ error: "Invalid contentId." }, { status: 400 });
    }

    const { data: item, error: itemError } = await supabase
      .from("content_items")
      .select("id,status")
      .eq("id", contentId)
      .maybeSingle();
    if (itemError) throw new Error(itemError.message);
    if (!item) return NextResponse.json({ error: "Content not found." }, { status: 404 });

    const { data: targets, error: targetsError } = await supabase
      .from("content_targets")
      .select("id,status")
      .eq("content_id", contentId);
    if (targetsError) throw new Error(targetsError.message);
    if ((targets ?? []).some((target) => target.status === "publishing" || target.status === "needs_review")) {
      return NextResponse.json(
        { error: "This post has an active or unverified publishing attempt. Resolve it on Publishing Recovery before deleting." },
        { status: 409 },
      );
    }

    const { error: deleteTargetsError } = await supabase.from("content_targets").delete().eq("content_id", contentId);
    if (deleteTargetsError) throw new Error(deleteTargetsError.message);
    const { error } = await supabase.from("content_items").delete().eq("id", contentId);
    if (error) throw new Error(error.message);
    return NextResponse.json({
      ok: true,
      message: "Removed from BrandMind. This does not delete posts already published on social networks.",
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to delete content.";
    return NextResponse.json({ error: message }, { status: message.includes("Authentication") ? 401 : 500 });
  }
}
