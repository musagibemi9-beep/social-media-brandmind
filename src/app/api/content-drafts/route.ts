import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  try {
    const supabase = await createClient();
    const { data: claimsData, error: claimsError } = await supabase.auth.getClaims();
    if (claimsError || !claimsData?.claims?.sub) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    const brandId = new URL(request.url).searchParams.get("brandId");
    if (!brandId) return NextResponse.json({ error: "brandId is required." }, { status: 400 });
    const { data, error } = await supabase.from("content_drafts").select("*").eq("brand_id", brandId).order("created_at", { ascending: false }).limit(50);
    if (error) throw error;
    return NextResponse.json({ drafts: data ?? [] });
  } catch {
    return NextResponse.json({ error: "Unable to load content drafts." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const { data: claimsData, error: claimsError } = await supabase.auth.getClaims();
    const userId = claimsData?.claims?.sub;
    if (claimsError || !userId) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    const body = await request.json();
    const required = ["brandId", "platform", "topic", "sourceContent", "caption"];
    if (required.some((key) => typeof body[key] !== "string" || !body[key].trim())) return NextResponse.json({ error: "brandId, platform, topic, sourceContent and caption are required." }, { status: 400 });
    const { data, error } = await supabase.from("content_drafts").insert({
      brand_id: body.brandId,
      platform: body.platform,
      content_type: body.contentType || "social post",
      topic: body.topic,
      source_content: body.sourceContent,
      title: body.title || null,
      caption: body.caption,
      hashtags: Array.isArray(body.hashtags) ? body.hashtags.filter((v: unknown): v is string => typeof v === "string") : [],
      rationale: body.rationale || null,
      created_by: userId,
    }).select().single();
    if (error) throw error;
    return NextResponse.json({ draft: data }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Unable to save content draft." }, { status: 500 });
  }
}
