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
    const { supabase } = await userId();
    const body = await request.json();
    if (!body.contentId) return NextResponse.json({ error: "contentId is required." }, { status: 400 });

    const { data: previous, error: previousError } = await supabase
      .from("content_items")
      .select("id, brand_id, title, caption, hashtags, platform, format, objective, status")
      .eq("id", body.contentId)
      .maybeSingle();
    if (previousError) throw new Error(previousError.message);
    if (!previous) return NextResponse.json({error:"Content not found."},{status:404});
    if (body.brandId !== undefined && body.brandId !== previous.brand_id) return NextResponse.json({error:"Copy the post into the other brand instead of moving the original."},{status:409});

    // Historical destinations are authoritative even when a legacy parent says "draft".
    const {data:historical,error:historyError}=await supabase.from("content_targets")
      .select("id").eq("content_id",previous.id).or("status.neq.queued,provider_post_id.not.is.null,published_at.not.is.null").limit(1);
    if(historyError)throw new Error("Unable to verify publication history.");
    if(historical?.length||["published","partial","publishing","failed","needs_review"].includes(previous.status)){
      return NextResponse.json({error:"This post has publishing history. Create a copy to edit it.",code:"CONTENT_HISTORY_LOCKED"},{status:409});
    }
    const requestedStatus = body.status ?? "draft";
    if (!["draft", "approved", "scheduled", "archived"].includes(requestedStatus)) {
      return NextResponse.json({ error: "Status can only be set to draft, approved, scheduled, or archived." }, { status: 400 });
    }
    const updates = {
      brand_id: previous.brand_id,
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
    const { data, error } = await supabase.from("content_items").update(updates).eq("id", body.contentId).eq("brand_id",previous.brand_id).eq("status",previous.status).select("*").maybeSingle();
    if (error) throw new Error(error.message);
    if(!data)return NextResponse.json({error:"This post changed. Refresh before editing."},{status:409});

    if (previous) {
      const changedFields: string[] = [];
      if (previous.caption !== updates.caption) changedFields.push("caption");
      if (JSON.stringify(previous.hashtags ?? []) !== JSON.stringify(updates.hashtags ?? [])) changedFields.push("hashtags");
      if (previous.title !== updates.title) changedFields.push("title");

      for (const feedbackCategory of changedFields) {
        await recordLearningEvent({
          brandId: data.brand_id,
          contentItemId: data.id,
          eventType: "edited",
          eventSource: "user_action",
          metadata: { feedbackCategory, platform: data.platform, objective: data.objective ?? "unspecified", format: data.format },
        });
      }
      if (previous.status !== "approved" && data.status === "approved") {
        await recordLearningEvent({
          brandId: data.brand_id,
          contentItemId: data.id,
          eventType: "approved",
          eventSource: "user_action",
          metadata: { platform: data.platform, objective: data.objective ?? "unspecified", format: data.format },
        });
      }
    }

    return NextResponse.json({ item: data });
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
    }).select("*").single();
    if (error) throw new Error(error.message);
    return NextResponse.json({ item: data }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to save content.";
    return NextResponse.json({ error: message }, { status: message.includes("Authentication") ? 401 : 500 });
  }
}


export async function DELETE(request: Request) {
  try {
    const { supabase } = await userId();
    const url = new URL(request.url);
    const contentId = url.searchParams.get("contentId");
    if (!contentId) return NextResponse.json({ error: "contentId is required." }, { status: 400 });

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
      return NextResponse.json({ error: "This post has an active or unverified publishing attempt. Resolve it before deleting." }, { status: 409 });
    }

    const { error: deleteTargetsError } = await supabase.from("content_targets").delete().eq("content_id", contentId);
    if (deleteTargetsError) throw new Error(deleteTargetsError.message);
    const { error: deleteItemError } = await supabase.from("content_items").delete().eq("id", contentId);
    if (deleteItemError) throw new Error(deleteItemError.message);

    return NextResponse.json({ success: true, message: "Removed from BrandMind. This does not delete posts already published on social networks." });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to delete content.";
    return NextResponse.json({ error: message }, { status: message.includes("Authentication") ? 401 : 500 });
  }
}
