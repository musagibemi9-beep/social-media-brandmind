"use client";

import { useCallback, useEffect, useState } from "react";
import AppIcon from "@/components/app-icon";
import SupportRequestForm from "./request-form";

type TicketSummary = {
  id: string;
  ticket_number: string | null;
  category: string;
  subject: string | null;
  priority: string;
  status: string;
  csat_rating: number | null;
  created_at: string;
  updated_at: string;
};

type ThreadData = {
  ticket: TicketSummary & {
    message: string;
    resolution_summary: string | null;
    csat_comment: string | null;
  };
  messages: Array<{
    id: string;
    author_type: string;
    body: string;
    delivery_status: string;
    created_at: string;
  }>;
  emailDeliveryConfigured: boolean;
};

const STATUS_STYLE: Record<string, string> = {
  new: "bg-blue-50 text-blue-800 border-blue-200",
  in_progress: "bg-amber-50 text-amber-800 border-amber-200",
  awaiting_customer: "bg-indigo-50 text-indigo-800 border-indigo-200",
  resolved: "bg-emerald-50 text-emerald-800 border-emerald-200",
  closed: "bg-slate-100 text-slate-700 border-slate-200",
};

export default function SupportPortal({
  workspaces,
}: {
  workspaces: Array<{ id: string; name: string }>;
}) {
  const [tickets, setTickets] = useState<TicketSummary[]>([]);
  const [emailConfigured, setEmailConfigured] = useState(false);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [thread, setThread] = useState<ThreadData | null>(null);
  const [replyText, setReplyText] = useState("");
  const [csatRating, setCsatRating] = useState<number>(5);
  const [csatComment, setCsatComment] = useState("");
  const [actionBusy, setActionBusy] = useState(false);
  const [actionMessage, setActionMessage] = useState("");

  const loadTickets = useCallback(async () => {
    try {
      const res = await fetch("/api/support", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      setTickets(Array.isArray(data.tickets) ? data.tickets : []);
      setEmailConfigured(Boolean(data.emailDeliveryConfigured));
    } finally {
      setLoading(false);
    }
  }, []);

  const loadThread = useCallback(async (ticketId: string) => {
    setSelectedId(ticketId);
    setActionMessage("");
    const res = await fetch(`/api/support/${encodeURIComponent(ticketId)}`, { cache: "no-store" });
    if (res.ok) {
      const data = (await res.json()) as ThreadData;
      setThread(data);
    }
  }, []);

  useEffect(() => {
    void loadTickets();
  }, [loadTickets]);

  async function sendReply(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedId || actionBusy || replyText.trim().length < 2) return;
    setActionBusy(true);
    setActionMessage("");
    try {
      const res = await fetch(`/api/support/${encodeURIComponent(selectedId)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reply", body: replyText }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Unable to send reply.");
      setReplyText("");
      setActionMessage("Reply added.");
      await Promise.all([loadThread(selectedId), loadTickets()]);
    } catch (err) {
      setActionMessage(err instanceof Error ? err.message : "Unable to send reply.");
    } finally {
      setActionBusy(false);
    }
  }

  async function sendCsat(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedId || actionBusy) return;
    setActionBusy(true);
    setActionMessage("");
    try {
      const res = await fetch(`/api/support/${encodeURIComponent(selectedId)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "csat", rating: csatRating, comment: csatComment }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Unable to submit rating.");
      setActionMessage("Thank you — rating recorded.");
      await Promise.all([loadThread(selectedId), loadTickets()]);
    } catch (err) {
      setActionMessage(err instanceof Error ? err.message : "Unable to submit rating.");
    } finally {
      setActionBusy(false);
    }
  }

  return (
    <div className="space-y-8">
      <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-700">
        {emailConfigured
          ? "Replies appear below and trigger email notifications."
          : "All support replies and status updates appear below in your ticket inbox (outbound email awaits SMTP setup)."}
      </div>

      <SupportRequestForm
        workspaces={workspaces}
        onCreated={() => {
          void loadTickets();
        }}
      />

      <section aria-label="Your support requests" className="border-t border-slate-200 pt-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-lg font-bold text-[#0F52BA]">Your support tickets</h3>
          <button
            type="button"
            onClick={() => void loadTickets()}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700"
          >
            <AppIcon name="refresh-cw" size={13} /> Refresh
          </button>
        </div>

        {loading ? (
          <p className="mt-3 text-sm text-slate-500">Loading tickets...</p>
        ) : tickets.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">No support requests submitted yet.</p>
        ) : (
          <div className="mt-4 grid gap-3">
            {tickets.map((t) => (
              <div
                key={t.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-slate-700">
                      {t.ticket_number || t.id.slice(0, 8)}
                    </span>
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold uppercase ${
                        STATUS_STYLE[t.status] || "bg-slate-100 text-slate-700 border-slate-200"
                      }`}
                    >
                      {t.status.replace("_", " ")}
                    </span>
                    <span className="text-xs text-slate-500">{t.priority} · {t.category}</span>
                  </div>
                  <p className="mt-1 truncate text-sm font-semibold text-slate-900">
                    {t.subject || "Support request"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void loadThread(t.id)}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[#0F52BA] px-3 py-1.5 text-xs font-semibold text-[#0F52BA]"
                >
                  <AppIcon name="message-circle" size={14} /> View thread
                </button>
              </div>
            ))}
          </div>
        )}

        {thread && (
          <div className="mt-6 rounded-2xl border border-slate-200 bg-slate-50 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
              <div>
                <h4 className="font-bold text-slate-900">
                  {thread.ticket.ticket_number || thread.ticket.id.slice(0, 8)} · {thread.ticket.subject || "Support conversation"}
                </h4>
                <p className="text-xs text-slate-600">
                  Status: {thread.ticket.status.replace("_", " ")} · Priority: {thread.ticket.priority}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setThread(null);
                  setSelectedId(null);
                }}
                className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700"
              >
                <AppIcon name="x" size={13} /> Close
              </button>
            </div>

            {thread.ticket.resolution_summary && (
              <div className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
                <strong>Resolution summary:</strong> {thread.ticket.resolution_summary}
              </div>
            )}

            <div className="mt-4 space-y-2">
              {thread.messages.map((m) => (
                <div
                  key={m.id}
                  className={`rounded-xl border p-3 text-sm ${
                    m.author_type === "admin"
                      ? "border-blue-200 bg-blue-50/70"
                      : "border-slate-200 bg-white"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                    <div className="flex items-center gap-2">
                      <strong>{m.author_type === "admin" ? "ARSTARCOM Support" : "You"}</strong>
                      {m.author_type === "admin" && (
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                            m.delivery_status === "email_sent"
                              ? "bg-emerald-100 text-emerald-800"
                              : m.delivery_status === "email_failed"
                                ? "bg-amber-100 text-amber-800"
                                : "bg-slate-100 text-slate-700"
                          }`}
                        >
                          {m.delivery_status === "email_sent"
                            ? "Delivered via email"
                            : m.delivery_status === "email_failed"
                              ? "Email failed — visible in inbox"
                              : "In-app inbox only"}
                        </span>
                      )}
                    </div>
                    <span>{new Date(m.created_at).toLocaleString("en-GB", { timeZone: "Africa/Kampala" })}</span>
                  </div>
                  <p className="mt-1 whitespace-pre-wrap text-slate-900">{m.body}</p>
                </div>
              ))}
            </div>

            {thread.ticket.status !== "closed" && (
              <form onSubmit={sendReply} className="mt-4 space-y-2">
                <label className="block text-xs font-semibold text-slate-800">
                  Add reply
                  <textarea
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    rows={3}
                    placeholder="Share follow-up context or answer support's question..."
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-900"
                  />
                </label>
                <button
                  type="submit"
                  disabled={actionBusy || replyText.trim().length < 2}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-[#0F52BA] px-4 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
                >
                  <AppIcon name="send" size={13} /> Send reply
                </button>
              </form>
            )}

            {["resolved", "closed"].includes(thread.ticket.status) && !thread.ticket.csat_rating && (
              <form onSubmit={sendCsat} className="mt-4 rounded-xl border border-slate-200 bg-white p-4">
                <h5 className="text-sm font-bold text-slate-900">Rate your support experience</h5>
                <div className="mt-2 flex flex-wrap gap-2">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setCsatRating(n)}
                      className={`inline-flex min-h-9 min-w-9 items-center justify-center gap-1 rounded-lg border px-3 text-xs font-semibold ${
                        csatRating === n
                          ? "border-[#0F52BA] bg-[#0F52BA] text-white"
                          : "border-slate-300 bg-white text-slate-800"
                      }`}
                    >
                      <AppIcon name="star" size={13} /> {n}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  value={csatComment}
                  onChange={(e) => setCsatComment(e.target.value)}
                  placeholder="Optional feedback note"
                  className="mt-2 min-h-9 w-full rounded-lg border border-slate-200 px-3 text-sm"
                />
                <button
                  type="submit"
                  disabled={actionBusy}
                  className="mt-2 inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-[#1B3764] px-4 text-xs font-semibold text-white"
                >
                  <AppIcon name="check" size={13} /> Submit rating
                </button>
              </form>
            )}

            {thread.ticket.csat_rating && (
              <p className="mt-3 text-xs font-semibold text-emerald-800">
                CSAT rating submitted: {thread.ticket.csat_rating}/5
              </p>
            )}

            {actionMessage && (
              <p role="status" className="mt-2 text-xs font-semibold text-[#0F52BA]">
                {actionMessage}
              </p>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
