import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  try {
    const supabase = await createClient();
    const { data: claims, error: authError } = await supabase.auth.getClaims();
    if (authError || !claims?.claims?.sub) throw new Error("Authentication required.");
    const url = new URL(request.url);
    const contentId = url.searchParams.get("contentId");
    let query = supabase.from("content_targets").select("id,content_id,social_account_id,status,scheduled_at,published_at,provider_post_id,last_error,attempt_count,social_accounts(platform,account_name,username)").order("scheduled_at", { ascending: true });
    if (contentId) query = query.eq("content_id", contentId);
    const { data, error } = await query;
    if (error) throw new Error(error.message);
    return NextResponse.json({ targets: data ?? [] });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to load publishing targets.";
    return NextResponse.json({ error: message }, { status: message.includes("Authentication") ? 401 : 500 });
  }
}

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const { data: claims, error: authError } = await supabase.auth.getClaims();
    if (authError || !claims?.claims?.sub) throw new Error("Authentication required.");
    const body = await request.json();
    if (!body.contentId || !Array.isArray(body.socialAccountIds) || !body.socialAccountIds.length) return NextResponse.json({ error: "contentId and at least one social account are required." }, { status: 400 });
    const scheduledAt = body.scheduledAt ?? null;
    const rows = body.socialAccountIds.map((socialAccountId: string) => ({ content_id: body.contentId, social_account_id: socialAccountId, status: scheduledAt ? "queued" : "queued", scheduled_at: scheduledAt }));
    const { data, error } = await supabase.from("content_targets").upsert(rows, { onConflict: "content_id,social_account_id" }).select("*");
    if (error) throw new Error(error.message);
    const { error: contentError } = await supabase.from("content_items").update({ status: scheduledAt ? "scheduled" : "draft", scheduled_at: scheduledAt }).eq("id", body.contentId);
    if (contentError) throw new Error(contentError.message);
    return NextResponse.json({ targets: data ?? [] }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to save publishing targets.";
    return NextResponse.json({ error: message }, { status: message.includes("Authentication") ? 401 : 500 });
  }
}
