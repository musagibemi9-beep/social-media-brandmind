import { NextResponse } from "next/server";
import {
  extractAdminRequestContext,
  requirePlatformAdmin,
  validateAuditedAdminMutation,
} from "@/lib/admin/platform-admin";
import {
  dispatchSupportEmailNotification,
  getSupportEmailDeliveryConfig,
} from "@/lib/support/support-service";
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
      guard.admin.from("brandmind_support_requests").select("*").eq("id", ticketId).maybeSingle(),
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

    let resolvedTicket = ticket;
    if (!ticket.first_admin_read_at) {
      const readAt = new Date().toISOString();
      const { error: readErr } = await guard.admin
        .from("brandmind_support_requests")
        .update({ first_admin_read_at: readAt })
        .eq("id", ticketId)
        .is("first_admin_read_at", null);
      if (!readErr) {
        resolvedTicket = { ...ticket, first_admin_read_at: readAt };
      }
    }

    const emailConfig = getSupportEmailDeliveryConfig();
    return NextResponse.json(
      {
        ticket: resolvedTicket,
        messages: messages ?? [],
        events: events ?? [],
        emailDeliveryConfigured: emailConfig.configured,
        emailDeliveryDetail: emailConfig.detail,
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

  let status: string | null = null;
  if (typeof body.status === "string") {
    if (!VALID_STATUSES.has(body.status)) {
      return NextResponse.json({ error: "Invalid support ticket status." }, { status: 400, headers });
    }
    status = body.status;
  }

  let priority: string | null = null;
  if (typeof body.priority === "string") {
    if (!VALID_PRIORITIES.has(body.priority)) {
      return NextResponse.json({ error: "Invalid ticket priority." }, { status: 400, headers });
    }
    priority = body.priority;
  }

  let setAssigned = false;
  let assignedTo: string | null = null;
  if (body.assignedTo !== undefined) {
    if (body.assignedTo === null || body.assignedTo === "") {
      setAssigned = true;
      assignedTo = null;
    } else if (typeof body.assignedTo === "string" && UUID_RE.test(body.assignedTo)) {
      setAssigned = true;
      assignedTo = body.assignedTo;
    } else {
      return NextResponse.json({ error: "Invalid assignee UUID." }, { status: 400, headers });
    }
  }

  const setEscalated = body.escalatedTo !== undefined;
  const escalatedTo =
    setEscalated && typeof body.escalatedTo === "string" && body.escalatedTo.trim()
      ? body.escalatedTo.trim().slice(0, 100)
      : null;

  const setResolution = typeof body.resolutionSummary === "string";
  const resolutionSummary = setResolution ? String(body.resolutionSummary).trim().slice(0, 1500) || null : null;
  const ctx = extractAdminRequestContext(request);

  const { data, error } = await guard.admin.rpc("arstar_admin_update_ticket_tx", {
    p_actor_id: guard.session.userId,
    p_actor_role: guard.session.role,
    p_ticket_id: ticketId,
    p_status: status,
    p_priority: priority,
    p_assigned_to: assignedTo,
    p_set_assigned: setAssigned,
    p_escalated_to: escalatedTo,
    p_set_escalated: setEscalated,
    p_resolution_summary: resolutionSummary,
    p_set_resolution: setResolution,
    p_reason: auditCheck.reason,
    p_ip_hash: ctx.ipHash,
    p_user_agent: ctx.userAgent,
  });

  if (error || !data) {
    const msg = error?.message || "Unable to update support ticket.";
    return NextResponse.json(
      { error: msg },
      { status: /TICKET_NOT_FOUND/i.test(msg) ? 404 : 503, headers },
    );
  }

  let updatedTicket = (data as Record<string, unknown>).ticket as Record<string, unknown> | undefined;
  if (setAssigned) {
    let assigneeEmail: string | null = null;
    if (assignedTo) {
      if (assignedTo === guard.session.userId && guard.session.email) {
        assigneeEmail = guard.session.email;
      } else {
        const { data: userLookup } = await guard.admin.auth.admin.getUserById(assignedTo).catch(() => ({ data: null }));
        assigneeEmail = userLookup?.user?.email ?? null;
      }
    }
    const { data: emailPatched } = await guard.admin
      .from("brandmind_support_requests")
      .update({ assigned_to_email: assigneeEmail })
      .eq("id", ticketId)
      .select("*")
      .maybeSingle();
    if (emailPatched) updatedTicket = emailPatched;
  }

  return NextResponse.json({ ok: true, ticket: updatedTicket }, { headers });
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

  const emailConfig = getSupportEmailDeliveryConfig();
  let deliveryStatus = "recorded";
  let providerMessageId: string | null = null;
  let deliveryError: string | null = null;

  if (!isInternalNote) {
    const dispatch = await dispatchSupportEmailNotification({
      toEmail: ticket.contact_email,
      ticketNumber: ticket.ticket_number,
      subject: ticket.subject,
      body: parsedReply.body,
    });
    deliveryStatus = dispatch.deliveryStatus;
    providerMessageId = dispatch.providerMessageId;
    deliveryError = dispatch.errorDetail;
  }

  const ctx = extractAdminRequestContext(request);
  const { data, error } = await guard.admin.rpc("arstar_admin_reply_ticket_tx", {
    p_actor_id: guard.session.userId,
    p_actor_role: guard.session.role,
    p_ticket_id: ticketId,
    p_body: parsedReply.body,
    p_is_internal_note: isInternalNote,
    p_delivery_status: deliveryStatus,
    p_reason: auditCheck.reason,
    p_ip_hash: ctx.ipHash,
    p_user_agent: ctx.userAgent,
  });

  if (error || !data) {
    return NextResponse.json({ error: error?.message || "Unable to save reply." }, { status: 503, headers });
  }

  return NextResponse.json(
    {
      ok: true,
      message: (data as Record<string, unknown>).message,
      deliveryStatus,
      providerMessageId,
      deliveryError,
      emailDeliveryConfigured: emailConfig.configured,
      emailDeliveryDetail: emailConfig.detail,
    },
    { status: 201, headers },
  );
}
