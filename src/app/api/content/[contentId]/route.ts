import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const EDITABLE_STATUSES = new Set(["draft", "approved", "scheduled", "archived"]);

export async function PATCH(request: Request, { params }: { params: Promise<{ contentId: string }> }) {
  try {
    const supabase = await createClient();
    const { data: claims, error: authError } = await supabase.auth.getClaims();
    if (authError || !claims?.claims?.sub) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }
    const actorId = claims.claims.sub;
    const { contentId } = await params;
    if (!UUID.test(contentId)) {
      return NextResponse.json({ error: "Invalid contentId." }, { status: 400 });
    }

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json({ error: "Invalid request payload." }, { status: 400 });
    }

    if ("published_at" in body || "provider_post_ids" in body || "created_by" in body || "publish_request_key" in body) {
      return NextResponse.json(
        { error: "Publication timestamps and provider post IDs are system-managed.", code: "IMMUTABLE_PUBLISHING_FIELDS" },
        { status: 409 },
      );
    }

    let expectedBrandId: string | null = null;
    if ("brand_id" in body) {
      if (typeof body.brand_id !== "string" || !UUID.test(body.brand_id)) {
        return NextResponse.json(
          { error: "Copy the post into the other brand instead of moving the original." },
          { status: 409 },
        );
      }
      expectedBrandId = body.brand_id;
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

    const { data, error } = await supabase.rpc("update_editable_content_item", {
      p_content_id: contentId,
      p_actor_id: actorId,
      p_expected_brand_id: expectedBrandId,
      p_updates: update,
    });
    if (error) {
      if (error.code === "P0002") {
        return NextResponse.json({ error: "Content not found." }, { status: 404 });
      }
      if (error.code === "23514") {
        return NextResponse.json(
          { error: "This post has publishing history. Create a copy to edit it.", code: "CONTENT_HISTORY_LOCKED" },
          { status: 409 },
        );
      }
      if (error.code === "42501") {
        if (error.message.includes("CROSS_BRAND_MOVE")) {
          return NextResponse.json(
            { error: "Copy the post into the other brand instead of moving the original." },
            { status: 409 },
          );
        }
        if (error.message.includes("IMMUTABLE_PUBLISHING_FIELDS")) {
          return NextResponse.json(
            { error: "Publication timestamps and provider post IDs are system-managed.", code: "IMMUTABLE_PUBLISHING_FIELDS" },
            { status: 409 },
          );
        }
        return NextResponse.json({ error: "Not authorized to update this content." }, { status: 403 });
      }
      if (error.code === "22023") {
        return NextResponse.json({ error: error.message }, { status: 400 });
      }
      throw new Error(error.message);
    }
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
    const actorId = claims.claims.sub;
    const { contentId } = await params;
    if (!UUID.test(contentId)) {
      return NextResponse.json({ error: "Invalid contentId." }, { status: 400 });
    }

    const { error } = await supabase.rpc("delete_safe_content_item", {
      p_content_id: contentId,
      p_actor_id: actorId,
    });
    if (error) {
      if (error.code === "P0002") {
        return NextResponse.json({ error: "Content not found." }, { status: 404 });
      }
      if (error.code === "23514" || error.code === "23503") {
        return NextResponse.json(
          { error: "This post has an active, unverified, or audited publishing attempt. Resolve or archive it before deleting.", code: "CONTENT_DELETE_BLOCKED" },
          { status: 409 },
        );
      }
      if (error.code === "42501") {
        return NextResponse.json({ error: "Not authorized to delete this content." }, { status: 403 });
      }
      throw new Error(error.message);
    }
    return NextResponse.json({
      ok: true,
      message: "Removed from ARSTARCOM. This does not delete posts already published on social networks.",
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to delete content.";
    return NextResponse.json({ error: message }, { status: message.includes("Authentication") ? 401 : 500 });
  }
}
