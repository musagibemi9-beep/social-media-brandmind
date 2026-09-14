import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function PATCH(request: Request, { params }: { params: Promise<{ contentId: string }> }) {
  try {
    const supabase = await createClient();
    const { data: claims, error: authError } = await supabase.auth.getClaims();
    if (authError || !claims?.claims?.sub) throw new Error("Authentication required.");
    const { contentId } = await params;
    const body = await request.json();
    const allowed = ["title","caption","hashtags","platform","format","objective","source_content","source_url","ai_rationale","media_urls","status","scheduled_at","published_at","provider_post_ids"] as const;
    const update: Record<string, unknown> = {};
    for (const key of allowed) if (key in body) update[key] = body[key];
    const { data, error } = await supabase.from("content_items").update(update).eq("id", contentId).select("*").single();
    if (error) throw new Error(error.message);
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
    if (authError || !claims?.claims?.sub) throw new Error("Authentication required.");
    const { contentId } = await params;
    const { error } = await supabase.from("content_items").delete().eq("id", contentId);
    if (error) throw new Error(error.message);
    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to delete content.";
    return NextResponse.json({ error: message }, { status: message.includes("Authentication") ? 401 : 500 });
  }
}
