import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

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
    let query = supabase.from("content_items").select("*").order("updated_at", { ascending: false });
    if (brandId) query = query.eq("brand_id", brandId);
    if (status) query = query.eq("status", status);
    const { data, error } = await query;
    if (error) throw new Error(error.message);
    return NextResponse.json({ items: data ?? [], userId: id });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to load content.";
    return NextResponse.json({ error: message }, { status: message.includes("Authentication") ? 401 : 500 });
  }
}

export async function POST(request: Request) {
  try {
    const { supabase, id } = await userId();
    const body = await request.json();
    if (!body.brandId || !body.title) return NextResponse.json({ error: "brandId and title are required." }, { status: 400 });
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
      status: body.status ?? "draft",
      scheduled_at: body.scheduledAt ?? null,
      provider_post_ids: body.providerPostIds ?? {},
    }).select("*").single();
    if (error) throw new Error(error.message);
    return NextResponse.json({ item: data }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to save content.";
    return NextResponse.json({ error: message }, { status: message.includes("Authentication") ? 401 : 500 });
  }
}
