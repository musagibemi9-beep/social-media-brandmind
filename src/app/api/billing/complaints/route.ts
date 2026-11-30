import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const CATEGORIES = new Set(["quota_confusion", "upgrade_delay", "extension_expiry", "plan_mismatch", "other"]);
const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };

export async function GET(request: Request) {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) {
    return NextResponse.json({ error: "Sign in first." }, { status: 401, headers });
  }

  const workspaceId = new URL(request.url).searchParams.get("workspaceId") ?? "";
  const admin = createAdminClient();
  let query = admin
    .from("arstar_billing_complaints")
    .select("id, workspace_id, category, summary, status, resolution_note, created_at, resolved_at")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(20);

  if (UUID_RE.test(workspaceId)) {
    query = query.eq("workspace_id", workspaceId);
  }

  const { data, error } = await query;
  if (error) return NextResponse.json({ error: "Unable to load billing inquiries." }, { status: 503, headers });
  return NextResponse.json({ complaints: data ?? [] }, { headers });
}

export async function POST(request: Request) {
  const requestOrigin = new URL(request.url).origin;
  if (request.headers.get("origin") !== requestOrigin || request.headers.get("sec-fetch-site") === "cross-site") {
    return NextResponse.json({ error: "Invalid origin." }, { status: 403, headers });
  }

  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) {
    return NextResponse.json({ error: "Sign in first." }, { status: 401, headers });
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400, headers });
  }

  const workspaceId = typeof body.workspaceId === "string" && UUID_RE.test(body.workspaceId) ? body.workspaceId : "";
  const category = typeof body.category === "string" && CATEGORIES.has(body.category) ? body.category : "";
  const summary = typeof body.summary === "string" ? body.summary.trim() : "";

  if (!workspaceId || !category || summary.length < 10 || summary.length > 1500) {
    return NextResponse.json(
      { error: "Provide a workspace, category, and complaint summary (10–1500 characters)." },
      { status: 400, headers },
    );
  }

  const { data: member } = await supabase
    .from("workspace_members")
    .select("workspace_id")
    .eq("workspace_id", workspaceId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (!member) {
    return NextResponse.json({ error: "Workspace access denied." }, { status: 403, headers });
  }

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("arstar_billing_complaints")
    .insert({
      workspace_id: workspaceId,
      user_id: user.id,
      category,
      summary,
      status: "open",
    })
    .select("id, category, status, created_at")
    .single();

  if (error || !data) {
    return NextResponse.json({ error: "Unable to record billing inquiry." }, { status: 503, headers });
  }

  return NextResponse.json({ ok: true, complaint: data }, { status: 201, headers });
}
