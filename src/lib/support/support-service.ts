import "server-only";

import { randomBytes } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import type { SupportCategory, SupportPriority } from "./validation";

export type SupportEmailConfigStatus = {
  configured: boolean;
  provider: "resend" | "none";
  detail: string;
};

export function getSupportEmailDeliveryConfig(): SupportEmailConfigStatus {
  const resendKey = process.env.RESEND_API_KEY?.trim();
  if (resendKey) {
    return {
      configured: true,
      provider: "resend",
      detail: "Resend API configured for outbound support reply notifications.",
    };
  }
  const smtpHost = process.env.SMTP_HOST?.trim();
  if (smtpHost) {
    return {
      configured: false,
      provider: "none",
      detail: "SMTP_HOST is present without an active SMTP relay dependency — configure RESEND_API_KEY for verified outbound email dispatch.",
    };
  }
  return {
    configured: false,
    provider: "none",
    detail: "No outbound email provider configured — replies deliver inside Support Centre only.",
  };
}

export function isSupportEmailDeliveryConfigured(): boolean {
  return getSupportEmailDeliveryConfig().configured;
}

export type SupportEmailDispatchResult = {
  deliveryStatus: "email_sent" | "email_failed" | "email_not_configured" | "queued_in_app";
  provider: "resend" | "none";
  providerMessageId: string | null;
  errorDetail: string | null;
};

/**
 * Actually attempts email delivery when RESEND_API_KEY is configured and records
 * real provider acceptance (`email_sent` + providerMessageId) or honest failure (`email_failed`).
 * Never marks configured credentials alone as delivered.
 */
export async function dispatchSupportEmailNotification(input: {
  toEmail: string | null | undefined;
  ticketNumber: string | null;
  subject: string | null;
  body: string;
}): Promise<SupportEmailDispatchResult> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const recipient = input.toEmail?.trim();
  if (!apiKey || !recipient) {
    return {
      deliveryStatus: "email_not_configured",
      provider: "none",
      providerMessageId: null,
      errorDetail: !apiKey
        ? "RESEND_API_KEY not configured."
        : "Ticket contact_email is missing.",
    };
  }

  const fromEmail =
    process.env.SUPPORT_FROM_EMAIL?.trim() || "ARSTARCOM Support <onboarding@resend.dev>";
  const ticketRef = input.ticketNumber ? `[${input.ticketNumber}] ` : "";
  const safeSubject = `${ticketRef}Support reply: ${input.subject || "Your ARSTARCOM request"}`.slice(0, 180);

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [recipient],
        subject: safeSubject,
        text: `${input.body}\n\n---\nReply directly in your ARSTARCOM Support Centre (/support).`,
      }),
      signal: controller.signal,
    }).finally(() => clearTimeout(timer));

    const payload = (await res.json().catch(() => ({}))) as { id?: unknown; message?: unknown };
    if (!res.ok || typeof payload.id !== "string" || !payload.id) {
      return {
        deliveryStatus: "email_failed",
        provider: "resend",
        providerMessageId: null,
        errorDetail:
          typeof payload.message === "string"
            ? payload.message.slice(0, 200)
            : `Email provider returned HTTP ${res.status}`,
      };
    }

    return {
      deliveryStatus: "email_sent",
      provider: "resend",
      providerMessageId: payload.id,
      errorDetail: null,
    };
  } catch (err) {
    return {
      deliveryStatus: "email_failed",
      provider: "resend",
      providerMessageId: null,
      errorDetail: err instanceof Error ? err.message.slice(0, 200) : "Email request failed.",
    };
  }
}

export function generateSupportTicketNumber(): string {
  return "ARST-" + randomBytes(4).toString("hex").toUpperCase();
}

export async function createSupportTicketRecord(input: {
  userId: string;
  contactEmail: string;
  category: SupportCategory;
  subject: string;
  priority: SupportPriority;
  message: string;
  workspaceId: string | null;
  brandId: string | null;
  planTierSnapshot?: string | null;
}) {
  const admin = createAdminClient();
  const ticketNumber = generateSupportTicketNumber();
  const now = new Date().toISOString();

  const { data: ticket, error } = await admin
    .from("brandmind_support_requests")
    .insert({
      user_id: input.userId,
      contact_email: input.contactEmail,
      category: input.category,
      subject: input.subject,
      priority: input.priority,
      message: input.message,
      status: "new",
      ticket_number: ticketNumber,
      workspace_id: input.workspaceId,
      brand_id: input.brandId,
      plan_tier_snapshot: input.planTierSnapshot ?? null,
      updated_at: now,
    })
    .select("id, ticket_number, category, subject, priority, status, created_at")
    .single();

  if (error || !ticket) {
    throw error ?? new Error("Unable to create support ticket.");
  }

  await admin.from("brandmind_support_messages").insert({
    ticket_id: ticket.id,
    author_type: "customer",
    author_user_id: input.userId,
    is_internal_note: false,
    body: input.message,
    delivery_status: "queued_in_app",
  });

  await admin.from("brandmind_support_events").insert({
    ticket_id: ticket.id,
    actor_user_id: input.userId,
    actor_type: "customer",
    event_type: "ticket_created",
    to_value: "new",
    note: `Submitted under ${input.category} (${input.priority})`,
  });

  return ticket;
}

export async function listSupportTicketsForUser(userId: string) {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("brandmind_support_requests")
    .select("id, ticket_number, category, subject, priority, status, workspace_id, brand_id, resolution_summary, csat_rating, first_response_at, resolved_at, created_at, updated_at")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(40);

  if (error) throw error;
  return data ?? [];
}

export async function getUserTicketThread(userId: string, ticketId: string) {
  const admin = createAdminClient();
  const { data: ticket, error: ticketError } = await admin
    .from("brandmind_support_requests")
    .select("id, user_id, ticket_number, category, subject, priority, status, message, resolution_summary, csat_rating, csat_comment, csat_submitted_at, first_response_at, resolved_at, closed_at, created_at, updated_at")
    .eq("id", ticketId)
    .eq("user_id", userId)
    .maybeSingle();

  if (ticketError) throw ticketError;
  if (!ticket) return null;

  const [{ data: messages, error: msgErr }, { data: events, error: evtErr }] = await Promise.all([
    admin
      .from("brandmind_support_messages")
      .select("id, author_type, is_internal_note, body, delivery_status, created_at")
      .eq("ticket_id", ticketId)
      .eq("is_internal_note", false)
      .order("created_at", { ascending: true }),
    admin
      .from("brandmind_support_events")
      .select("id, actor_type, event_type, to_value, created_at")
      .eq("ticket_id", ticketId)
      .order("created_at", { ascending: true }),
  ]);

  if (msgErr) throw msgErr;
  if (evtErr) throw evtErr;

  return {
    ticket,
    messages: messages ?? [],
    events: (events ?? []).filter((e) => e.event_type !== "internal_note_added"),
    emailDeliveryConfigured: isSupportEmailDeliveryConfigured(),
  };
}
