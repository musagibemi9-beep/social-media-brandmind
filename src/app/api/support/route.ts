import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { parseSupportRequest } from "@/lib/support/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const responseHeaders = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };

export async function POST(request: Request) {
  try {
    const requestOrigin = new URL(request.url).origin;
    const suppliedOrigin = request.headers.get("origin");
    if (suppliedOrigin !== requestOrigin || request.headers.get("sec-fetch-site") === "cross-site") {
      return NextResponse.json({ error: "This request must originate from BrandMind." }, { status: 403, headers: responseHeaders });
    }
    if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
      return NextResponse.json({ error: "Expected JSON." }, { status: 415, headers: responseHeaders });
    }
    const raw = await request.text();
    if (raw.length > 15000) {
      return NextResponse.json({ error: "Request too large." }, { status: 413, headers: responseHeaders });
    }
    let input: unknown;
    try { input = JSON.parse(raw); } catch {
      return NextResponse.json({ error: "Invalid request." }, { status: 400, headers: responseHeaders });
    }
    const parsed = parseSupportRequest(input);
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400, headers: responseHeaders });

    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
      return NextResponse.json({ error: "Please sign in before sending a support request." }, { status: 401, headers: responseHeaders });
    }
    const contactEmail = user.email || parsed.value.replyEmail;
    if (!contactEmail) {
      return NextResponse.json({ error: "A reply email is required for accounts without an email address." }, { status: 400, headers: responseHeaders });
    }

    const db = createAdminClient();
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const { count, error: countError } = await db
      .from("brandmind_support_requests")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id).gte("created_at", since);
    if (countError) throw countError;
    if ((count ?? 0) >= 5) {
      return NextResponse.json({ error: "Support request limit reached for today. Try again later." }, { status: 429, headers: responseHeaders });
    }

    const { data, error } = await db.from("brandmind_support_requests").insert({
      user_id: user.id, contact_email: contactEmail,
      category: parsed.value.category, message: parsed.value.message,
    }).select("id").single();
    if (error || !data) throw error ?? new Error("Support inbox unavailable.");

    return NextResponse.json({ ok: true, requestId: data.id }, { status: 201, headers: responseHeaders });
  } catch {
    return NextResponse.json({ error: "We couldn't save your request. Please try again later." }, { status: 503, headers: responseHeaders });
  }
}
