import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { parseSupportCsat, parseSupportReply } from "@/lib/support/validation";
import { getUserTicketThread } from "@/lib/support/support-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };

export async function GET(
  _request: Request,
  context: { params: Promise<{ ticketId: string }> },
) {
  const { ticketId } = await context.params;
  if (!UUID_RE.test(ticketId)) {
    return NextResponse.json({ error: "Invalid ticket ID." }, { status: 400, headers });
  }
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401, headers });
  }
  try {
    const thread = await getUserTicketThread(user.id, ticketId);
    if (!thread) return NextResponse.json({ error: "Support ticket not found." }, { status: 404, headers });
    return NextResponse.json(thread, { headers });
  } catch {
    return NextResponse.json({ error: "Unable to load ticket thread." }, { status: 503, headers });
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ ticketId: string }> },
) {
  const { ticketId } = await context.params;
  if (!UUID_RE.test(ticketId)) {
    return NextResponse.json({ error: "Invalid ticket ID." }, { status: 400, headers });
  }
  const requestOrigin = new URL(request.url).origin;
  const suppliedOrigin = request.headers.get("origin");
  if (suppliedOrigin !== requestOrigin || request.headers.get("sec-fetch-site") === "cross-site") {
    return NextResponse.json({ error: "Invalid origin." }, { status: 403, headers });
  }

  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401, headers });
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400, headers });
  }

  const admin = createAdminClient();
  const { data: ticket, error: lookupError } = await admin
    .from("brandmind_support_requests")
    .select("id, user_id, status")
    .eq("id", ticketId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (lookupError) {
    return NextResponse.json({ error: "Unable to verify support ticket." }, { status: 503, headers });
  }
  if (!ticket) {
    return NextResponse.json({ error: "Support ticket not found." }, { status: 404, headers });
  }

  if (body.action === "csat") {
    if (!["resolved", "closed"].includes(ticket.status)) {
      return NextResponse.json({ error: "CSAT feedback is enabled after the ticket is resolved." }, { status: 409, headers });
    }
    const parsed = parseSupportCsat(body);
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400, headers });

    const now = new Date().toISOString();
    const { error: updErr } = await admin
      .from("brandmind_support_requests")
      .update({
        csat_rating: parsed.rating,
        csat_comment: parsed.comment,
        csat_submitted_at: now,
        updated_at: now,
      })
      .eq("id", ticketId)
      .eq("user_id", user.id);

    if (updErr) return NextResponse.json({ error: "Unable to save feedback." }, { status: 503, headers });

    await admin.from("brandmind_support_events").insert({
      ticket_id: ticketId,
      actor_user_id: user.id,
      actor_type: "customer",
      event_type: "csat_submitted",
      to_value: String(parsed.rating),
      note: parsed.comment,
    });
    return NextResponse.json({ ok: true, rating: parsed.rating }, { headers });
  }

  if (ticket.status === "closed") {
    return NextResponse.json({ error: "Closed tickets cannot receive replies. Open a new support request instead." }, { status: 409, headers });
  }

  const parsedReply = parseSupportReply(body);
  if (!parsedReply.ok) return NextResponse.json({ error: parsedReply.error }, { status: 400, headers });

  const now = new Date().toISOString();
  const nextStatus = ticket.status === "awaiting_customer" || ticket.status === "resolved" ? "in_progress" : ticket.status;

  const { error: msgErr } = await admin.from("brandmind_support_messages").insert({
    ticket_id: ticketId,
    author_type: "customer",
    author_user_id: user.id,
    is_internal_note: false,
    body: parsedReply.body,
    delivery_status: "queued_in_app",
  });
  if (msgErr) return NextResponse.json({ error: "Unable to send reply." }, { status: 503, headers });

  await admin
    .from("brandmind_support_requests")
    .update({ status: nextStatus, updated_at: now })
    .eq("id", ticketId)
    .eq("user_id", user.id);

  await admin.from("brandmind_support_events").insert({
    ticket_id: ticketId,
    actor_user_id: user.id,
    actor_type: "customer",
    event_type: "customer_replied",
    from_value: ticket.status,
    to_value: nextStatus,
  });

  return NextResponse.json({ ok: true, status: nextStatus }, { status: 201, headers });
}
