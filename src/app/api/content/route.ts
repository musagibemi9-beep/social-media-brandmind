import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { recordLearningEvent } from "@/lib/ai/learning-events";

async function userId() {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data?.claims?.sub) throw new Error("Authentication required.");
  return { supabase, id: data.claims.sub };
}

export async function GET(request: Request) {
  try {
    const { supabase, id } = await userId();
    const url = new URL(request.url);
    const brandId = url.searchParams.get("brandId");
    const status = url.searchParams.get("status");
    const contentId = url.searchParams.get("contentId");
    let query = supabase.from("content_items").select("*").order("updated_at", { ascending: false });
    if (contentId) query = query.eq("id", contentId);
    if (brandId) query = query.eq("brand_id", brandId);
    if (status) query = query.eq("status", status);
    const { data, error } = await query;
    if (error) throw new Error(error.message);
    if (contentId) return NextResponse.json({ item: data?.[0] ?? null });
    return NextResponse.json({ items: data ?? [], userId: id });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to load content.";
    return NextResponse.json({ error: message }, { status: message.includes("Authentication") ? 401 : 500 });
  }
}

export async function PUT(request: Request) {
  try {
    const { supabase, id } = await userId();
    const body = await request.json();
    if (!body.contentId) return NextResponse.json({ error: "contentId is required." }, { status: 400 });

    const { data: previous, error: previousError } = await supabase
      .from("content_items")
      .select("id, brand_id, title, caption, hashtags, platform, format, objective, status")
      .eq("id", body.contentId)
      .maybeSingle();
    if (previousError) throw new Error(previousError.message);
    if (!previous) return NextResponse.json({ error: "Content not found." }, { status: 404 });
    if (body.brandId !== undefined && body.brandId !== previous.brand_id) {
      return NextResponse.json({ error: "Copy the post into the other brand instead of moving the original." }, { status: 409 });
    }

    const requestedStatus = body.status ?? "draft";
    if (!["draft", "approved", "scheduled", "archived"].includes(requestedStatus)) {
      return NextResponse.json({ error: "Status can only be set to draft, approved, scheduled, or archived." }, { status: 400 });
    }
    const updates = {
      title: body.title ?? "Untitled post",
      caption: body.caption ?? "",
      hashtags: body.hashtags ?? [],
      platform: body.platform ?? "multi-platform",
      format: body.format ?? "social-post",
      objective: body.objective ?? null,
      source_content: body.sourceContent ?? null,
      source_url: body.sourceUrl ?? null,
      ai_rationale: body.rationale ?? null,
      media_urls: body.mediaUrls ?? [],
      status: requestedStatus,
      scheduled_at: body.scheduledAt ?? null,
    };
    const { data, error } = await supabase.rpc("update_editable_content_item", {
      p_content_id: body.contentId,
      p_actor_id: id,
      p_expected_brand_id: body.brandId ?? previous.brand_id,
      p_updates: updates,
    });
    if (error) {
      if (error.code === "P0002") return NextResponse.json({ error: "Content not found." }, { status: 404 });
      if (error.code === "23514") {
        return NextResponse.json({ error: "This post has publishing history. Create a copy to edit it.", code: "CONTENT_HISTORY_LOCKED" }, { status: 409 });
      }
      if (error.code === "42501") {
        if (error.message.includes("CROSS_BRAND_MOVE")) {
          return NextResponse.json({ error: "Copy the post into the other brand instead of moving the original." }, { status: 409 });
        }
        return NextResponse.json({ error: "Not authorized to update this content." }, { status: 403 });
      }
      throw new Error(error.message);
    }
    if (!data) return NextResponse.json({ error: "This post changed. Refresh before editing." }, { status: 409 });

    const saved = data as {
      id: string;
      brand_id: string;
      title: string;
      caption: string;
      hashtags: unknown;
      platform: string;
      format: string;
      objective: string | null;
      status: string;
    };

    if (previous) {
      const changedFields: string[] = [];
      if (previous.caption !== updates.caption) changedFields.push("caption");
      if (JSON.stringify(previous.hashtags ?? []) !== JSON.stringify(updates.hashtags ?? [])) changedFields.push("hashtags");
      if (previous.title !== updates.title) changedFields.push("title");

      for (const feedbackCategory of changedFields) {
        await recordLearningEvent({
          brandId: saved.brand_id,
          contentItemId: saved.id,
          eventType: "edited",
          eventSource: "user_action",
          metadata: { feedbackCategory, platform: saved.platform, objective: saved.objective ?? "unspecified", format: saved.format },
        });
      }
      if (previous.status !== "approved" && saved.status === "approved") {
        await recordLearningEvent({
          brandId: saved.brand_id,
          contentItemId: saved.id,
          eventType: "approved",
          eventSource: "user_action",
          metadata: { platform: saved.platform, objective: saved.objective ?? "unspecified", format: saved.format },
        });
      }
    }

    return NextResponse.json({ item: saved });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to update content.";
    return NextResponse.json({ error: message }, { status: message.includes("Authentication") ? 401 : 500 });
  }
}

export async function POST(request: Request) {
  try {
    const { supabase, id } = await userId();
    const body = await request.json();
    if (!body.brandId || !body.title) return NextResponse.json({ error: "brandId and title are required." }, { status: 400 });
    const initialStatus = body.status ?? "draft";
    if (!["draft", "approved", "scheduled"].includes(initialStatus)) {
      return NextResponse.json({ error: "New posts can only be created as draft, approved, or scheduled." }, { status: 400 });
    }
    const evergreenEnabled = Boolean(body.evergreenEnabled);
    const repeatDaysRaw = Number(body.evergreenRepeatDays);
    const evergreenRepeatDays = evergreenEnabled
      ? (Number.isInteger(repeatDaysRaw) && repeatDaysRaw >= 7 && repeatDaysRaw <= 180 ? repeatDaysRaw : 21)
      : null;
    const cyclesRaw = Number(body.evergreenRemainingCycles);
    const evergreenRemainingCycles = evergreenEnabled
      ? (Number.isInteger(cyclesRaw) && cyclesRaw >= 1 && cyclesRaw <= 12 ? cyclesRaw : 3)
      : 0;
    const { data, error } = await supabase.from("content_items").insert({
      brand_id: body.brandId,
      created_by: id,
      title: body.title,
      caption: body.caption ?? "",
      hashtags: body.hashtags ?? [],
      platform: body.platform ?? "multi-platform",
      format: body.format ?? "social-post",
      objective: body.objective ?? null,
      source_content: body.sourceContent ?? null,
      source_url: body.sourceUrl ?? null,
      ai_rationale: body.rationale ?? null,
      media_urls: body.mediaUrls ?? [],
      status: initialStatus,
      scheduled_at: body.scheduledAt ?? null,
      provider_post_ids: {},
      evergreen_enabled: evergreenEnabled,
      evergreen_repeat_days: evergreenRepeatDays,
      evergreen_remaining_cycles: evergreenRemainingCycles,
    }).select("*").single();
    if (error) throw new Error(error.message);
    if (typeof body.arstarIdeaId === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.arstarIdeaId)) {
      await supabase.rpc("arstar_promote_idea_to_draft", {
        p_brand: body.brandId,
        p_idea: body.arstarIdeaId,
        p_content: data.id,
      });
    }
    return NextResponse.json({ item: data }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to save content.";
    return NextResponse.json({ error: message }, { status: message.includes("Authentication") ? 401 : 500 });
  }
}


export async function DELETE(request: Request) {
  try {
    const { supabase, id } = await userId();
    const url = new URL(request.url);
    const contentId = url.searchParams.get("contentId");
    if (!contentId) return NextResponse.json({ error: "contentId is required." }, { status: 400 });

    const { error } = await supabase.rpc("delete_safe_content_item", {
      p_content_id: contentId,
      p_actor_id: id,
    });
    if (error) {
      if (error.code === "P0002") return NextResponse.json({ error: "Content not found." }, { status: 404 });
      if (error.code === "23514" || error.code === "23503") {
        return NextResponse.json({ error: "This post has an active, unverified, or audited publishing attempt. Resolve or archive it before deleting.", code: "CONTENT_DELETE_BLOCKED" }, { status: 409 });
      }
      if (error.code === "42501") {
        return NextResponse.json({ error: "Not authorized to delete this content." }, { status: 403 });
      }
      throw new Error(error.message);
    }

    return NextResponse.json({ success: true, message: "Removed from BrandMind. This does not delete posts already published on social networks." });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to delete content.";
    return NextResponse.json({ error: message }, { status: message.includes("Authentication") ? 401 : 500 });
  }
}
