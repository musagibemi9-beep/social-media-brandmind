import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: claims, error: authError } = await supabase.auth.getClaims();
  if (authError || !claims?.claims?.sub) {
    return NextResponse.json({ error: "Sign in to retry publishing." }, { status: 401 });
  }

  let body: { targetId?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "A valid targetId is required." }, { status: 400 });
  }

  const targetId = typeof body.targetId === "string" ? body.targetId.trim() : "";
  if (!targetId) {
    return NextResponse.json({ error: "A targetId is required." }, { status: 400 });
  }

  const now = new Date().toISOString();
  const { data, error } = await supabase
    .from("content_targets")
    .update({
      status: "queued",
      scheduled_at: now,
      last_error: null,
      updated_at: now,
    })
    .eq("id", targetId)
    .eq("status", "failed")
    .select("id")
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: "Could not queue this post. Refresh and try again." }, { status: 500 });
  }
  if (!data) {
    return NextResponse.json({ error: "This destination is no longer failed. Refresh to see its latest status." }, { status: 409 });
  }

  return NextResponse.json({
    queued: true,
    targetId: data.id,
    message: "Queued for automatic publishing. The worker checks every minute.",
  });
}
