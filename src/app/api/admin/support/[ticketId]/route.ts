import { NextResponse } from "next/server";
import {
  recordAdminAuditLog,
  requirePlatformAdmin,
  validateAuditedAdminMutation,
} from "@/lib/admin/platform-admin";
import { isSupportEmailDeliveryConfigured } from "@/lib/support/support-service";
import { parseSupportReply } from "@/lib/support/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const VALID_STATUSES = new Set(["new", "in_progress", "awaiting_customer", "resolved", "closed"]);
const VALID_PRIORITIES = new Set(["low", "normal", "high", "urgent"]);
const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };

export async function GET(
  _request: Request,
  context: { params: Promise<{ ticketId: string }> },
) {
  const { ticketId } = await context.params;
  if (!UUID_RE.test(ticketId)) {
    return NextResponse.json({ error: "Invalid ticket ID." }, { status: 400, headers });
  }
  const guard = await requirePlatformAdmin("view_support");
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error, code: guard.code }, { status: guard.status, headers });
  }

  try {
    const [{ data: ticket, error: ticketError }, { data: messages }, { data: events }] = await Promise.all([
      guard.admin
        .from("brandmind_support_requests")
        .select("*")
        .eq("id", ticketId)
        .maybeSingle(),
      guard.admin
        .from("brandmind_support_messages")
        .select("*")
        .eq("ticket_id", ticketId)
        .order("created_at", { ascending: true }),
      guard.admin
        .from("brandmind_support_events")
        .select("*")
        .eq("ticket_id", ticketId)
        .order("created_at", { ascending: true }),
    ]);

    if (ticketError) throw ticketError;
    if (!ticket) return NextResponse.json({ error: "Support ticket not found." }, { status: 404, headers });

    return NextResponse.json(
      {
        ticket,
        messages: messages ?? [],
        events: events ?? [],
        emailDeliveryConfigured: isSupportEmailDeliveryConfigured(),
      },
      { headers },
    );
  } catch {
    return NextResponse.json({ error: "Unable to load support ticket details." }, { status: 503, headers });
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ ticketId: string }> },
) {
  const { ticketId } = await context.params;
  if (!UUID_RE.test(ticketId)) {
    return NextResponse.json({ error: "Invalid ticket ID." }, { status: 400, headers });
  }
  const guard = await requirePlatformAdmin("manage_support");
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error, code: guard.code }, { status: guard.status, headers });
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400, headers });
  }

  const auditCheck = validateAuditedAdminMutation(body);
  if (!auditCheck.ok) {
    return NextResponse.json({ error: auditCheck.error }, { status: 400, headers });
  }

  const { data: existing, error: fetchErr } = await guard.admin
    .from("brandmind_support_requests")
    .select("*")
    .eq("id", ticketId)
    .maybeSingle();

  if (fetchErr) return NextResponse.json({ error: "Unable to verify ticket." }, { status: 503, headers });
  if (!existing) return NextResponse.json({ error: "Ticket not found." }, { status: 404, headers });

  const now = new Date().toISOString();
  const patch: Record<string, unknown> = { updated_at: now };
  const changes: Array<{ eventType: string; fromVal: string | null; toVal: string | null }> = [];

  if (typeof body.status === "string" && body.status !== existing.status) {
    if (!VALID_STATUSES.has(body.status)) {
      return NextResponse.json({ error: "Invalid support ticket status." }, { status: 400, headers });
    }
    patch.status = body.status;
    if (body.status === "resolved" && !existing.resolved_at) patch.resolved_at = now;
    if (body.status === "closed" && !existing.closed_at) patch.closed_at = now;
    changes.push({ eventType: "status_changed", fromVal: existing.status, toVal: body.status });
  }

  if (typeof body.priority === "string" && body.priority !== existing.priority) {
    if (!VALID_PRIORITIES.has(body.priority)) {
      return NextResponse.json({ error: "Invalid ticket priority." }, { status: 400, headers });
    }
    patch.priority = body.priority;
    changes.push({ eventType: "priority_changed", fromVal: existing.priority, toVal: body.priority });
  }

  if (body.assignedTo !== undefined) {
    const nextAssignee =
      body.assignedTo === null || body.assignedTo === ""
        ? null
        : typeof body.assignedTo === "string" && UUID_RE.test(body.assignedTo)
          ? body.assignedTo
          : undefined;
    if (nextAssignee === undefined) {
      return NextResponse.json({ error: "Invalid assignee UUID." }, { status: 400, headers });
    }
    patch.assigned_to = nextAssignee;
    changes.push({ eventType: "assigned", fromVal: existing.assigned_to ?? null, toVal: nextAssignee });
  }

  if (body.escalatedTo !== undefined) {
    const nextEscalation =
      typeof body.escalatedTo === "string" && body.escalatedTo.trim()
        ? body.escalatedTo.trim().slice(0, 100)
        : null;
    patch.escalated_to = nextEscalation;
    changes.push({ eventType: "escalated", fromVal: existing.escalated_to ?? null, toVal: nextEscalation });
  }

  if (typeof body.resolutionSummary === "string") {
    patch.resolution_summary = body.resolutionSummary.trim().slice(0, 1500) || null;
  }

  const { data: updated, error: updErr } = await guard.admin
    .from("brandmind_support_requests")
    .update(patch)
    .eq("id", ticketId)
    .select("*")
    .single();

  if (updErr || !updated) {
    return NextResponse.json({ error: "Unable to update support ticket." }, { status: 503, headers });
  }

  for (const ch of changes) {
    await guard.admin.from("brandmind_support_events").insert({
      ticket_id: ticketId,
      actor_user_id: guard.session.userId,
      actor_type: "admin",
      event_type: ch.eventType,
      from_value: ch.fromVal,
      to_value: ch.toVal,
      note: auditCheck.reason,
    });
  }

  await recordAdminAuditLog({
    admin: guard.admin,
    session: guard.session,
    action: "support.ticket.updated",
    targetType: "support_ticket",
    targetId: ticketId,
    workspaceId: existing.workspace_id ?? null,
    reason: auditCheck.reason,
    metadata: { changes, ticketNumber: existing.ticket_number },
    request,
  });

  return NextResponse.json({ ok: true, ticket: updated }, { headers });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ ticketId: string }> },
) {
  const { ticketId } = await context.params;
  if (!UUID_RE.test(ticketId)) {
    return NextResponse.json({ error: "Invalid ticket ID." }, { status: 400, headers });
  }
  const guard = await requirePlatformAdmin("manage_support");
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error, code: guard.code }, { status: guard.status, headers });
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400, headers });
  }

  const parsedReply = parseSupportReply(body);
  if (!parsedReply.ok) {
    return NextResponse.json({ error: parsedReply.error }, { status: 400, headers });
  }

  const isInternalNote = body.isInternalNote === true;
  const auditReason =
    typeof body.reason === "string" && body.reason.trim().length >= 3
      ? body.reason.trim()
      : isInternalNote
        ? "Internal support note added"
        : "Support response sent in Support Centre";
  const auditCheck = validateAuditedAdminMutation({
    confirmed: body.confirmed ?? true,
    reason: auditReason,
  });
  if (!auditCheck.ok) {
    return NextResponse.json({ error: auditCheck.error }, { status: 400, headers });
  }

  const { data: ticket, error: lookupErr } = await guard.admin
    .from("brandmind_support_requests")
    .select("*")
    .eq("id", ticketId)
    .maybeSingle();

  if (lookupErr) return NextResponse.json({ error: "Unable to verify ticket." }, { status: 503, headers });
  if (!ticket) return NextResponse.json({ error: "Ticket not found." }, { status: 404, headers });

  const emailReady = isSupportEmailDeliveryConfigured();
  const deliveryStatus = isInternalNote
    ? "recorded"
    : emailReady
      ? "queued_in_app"
      : "email_not_configured";

  const { data: messageRow, error: msgErr } = await guard.admin
    .from("brandmind_support_messages")
    .insert({
      ticket_id: ticketId,
      author_type: "admin",
      author_user_id: guard.session.userId,
      is_internal_note: isInternalNote,
      body: parsedReply.body,
      delivery_status: deliveryStatus,
    })
    .select("*")
    .single();

  if (msgErr || !messageRow) {
    return NextResponse.json({ error: "Unable to save reply." }, { status: 503, headers });
  }

  const now = new Date().toISOString();
  if (!isInternalNote) {
    const nextStatus = ticket.status === "new" || ticket.status === "in_progress" ? "awaiting_customer" : ticket.status;
    await guard.admin
      .from("brandmind_support_requests")
      .update({
        status: nextStatus,
        first_response_at: ticket.first_response_at ?? now,
        assigned_to: ticket.assigned_to ?? guard.session.userId,
        updated_at: now,
      })
      .eq("id", ticketId);
  }

  await guard.admin.from("brandmind_support_events").insert({
    ticket_id: ticketId,
    actor_user_id: guard.session.userId,
    actor_type: "admin",
    event_type: isInternalNote ? "internal_note_added" : "admin_replied",
    to_value: isInternalNote ? "internal" : deliveryStatus,
    note: auditCheck.reason,
  });

  await recordAdminAuditLog({
    admin: guard.admin,
    session: guard.session,
    action: isInternalNote ? "support.ticket.internal_note" : "support.ticket.replied",
    targetType: "support_ticket",
    targetId: ticketId,
    workspaceId: ticket.workspace_id ?? null,
    reason: auditCheck.reason,
    metadata: { deliveryStatus, ticketNumber: ticket.ticket_number },
    request,
  });

  return NextResponse.json(
    {
      ok: true,
      message: messageRow,
      deliveryStatus,
      emailDeliveryConfigured: emailReady,
    },
    { status: 201, headers },
  );
}
