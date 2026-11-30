"use client";

import { useState } from "react";
import AppIcon from "@/components/app-icon";

const TOPICS = [
  ["account", "Account and sign-in"],
  ["publishing", "Publishing and connections"],
  ["scheduling", "Scheduling and calendar"],
  ["privacy", "Data and privacy"],
  ["billing", "Billing and subscriptions"],
  ["other", "Other question"],
] as const;

const PRIORITIES = [
  ["low", "Low — general question"],
  ["normal", "Normal — standard help"],
  ["high", "High — workflow blocked"],
  ["urgent", "Urgent — active incident"],
] as const;

export default function SupportRequestForm({
  workspaces = [],
  onCreated,
}: {
  workspaces?: Array<{ id: string; name: string }>;
  onCreated?: () => void;
}) {
  const [category, setCategory] = useState<string>("publishing");
  const [priority, setPriority] = useState<string>("normal");
  const [workspaceId, setWorkspaceId] = useState<string>(workspaces[0]?.id ?? "");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [replyEmail, setReplyEmail] = useState("");
  const [error, setError] = useState("");
  const [savedTicket, setSavedTicket] = useState<{ id: string; ticketNumber: string } | null>(null);
  const [sending, setSending] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending) return;
    setSending(true);
    setError("");
    setSavedTicket(null);
    try {
      const res = await fetch("/api/support", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category,
          priority,
          subject: subject.trim() || undefined,
          workspaceId: workspaceId || undefined,
          message,
          replyEmail: replyEmail || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Unable to send request.");
      setSavedTicket({ id: data.requestId, ticketNumber: data.ticketNumber || data.requestId });
      setMessage("");
      setSubject("");
      onCreated?.();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to send request.");
    } finally {
      setSending(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="support-topic" className="mb-1 block text-sm font-semibold text-slate-800">
            Topic
          </label>
          <select
            id="support-topic"
            value={category}
            onChange={(event) => setCategory(event.target.value)}
            className="min-h-10 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
          >
            {TOPICS.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="support-priority" className="mb-1 block text-sm font-semibold text-slate-800">
            Priority
          </label>
          <select
            id="support-priority"
            value={priority}
            onChange={(event) => setPriority(event.target.value)}
            className="min-h-10 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
          >
            {PRIORITIES.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="support-subject" className="mb-1 block text-sm font-semibold text-slate-800">
            Subject (optional)
          </label>
          <input
            id="support-subject"
            type="text"
            maxLength={160}
            value={subject}
            onChange={(event) => setSubject(event.target.value)}
            placeholder="Brief summary of the issue"
            className="min-h-10 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
          />
        </div>
        {workspaces.length > 0 && (
          <div>
            <label htmlFor="support-workspace" className="mb-1 block text-sm font-semibold text-slate-800">
              Workspace
            </label>
            <select
              id="support-workspace"
              value={workspaceId}
              onChange={(event) => setWorkspaceId(event.target.value)}
              className="min-h-10 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
            >
              <option value="">General account</option>
              {workspaces.map((ws) => (
                <option key={ws.id} value={ws.id}>
                  {ws.name}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      <div>
        <label htmlFor="support-message" className="mb-1 block text-sm font-semibold text-slate-800">
          Describe the issue
        </label>
        <textarea
          id="support-message"
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          required
          minLength={20}
          maxLength={2400}
          rows={4}
          placeholder="What happened and what error appeared?"
          className="w-full rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
        />
        <p className="mt-1 text-xs text-slate-500">20–2400 characters. Never share passwords or tokens.</p>
      </div>

      <div>
        <label htmlFor="support-reply-email" className="mb-1 block text-sm font-semibold text-slate-800">
          Reply email (optional)
        </label>
        <input
          id="support-reply-email"
          type="email"
          maxLength={254}
          value={replyEmail}
          onChange={(event) => setReplyEmail(event.target.value)}
          placeholder="Only needed if your account has no email"
          className="min-h-10 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
        />
      </div>

      {error ? (
        <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-800">
          {error}
        </p>
      ) : null}
      {savedTicket ? (
        <p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">
          Ticket {savedTicket.ticketNumber} created. Track replies below in Support Centre.
        </p>
      ) : null}

      <button
        type="submit"
        disabled={sending || message.trim().length < 20}
        className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-[#1B3764] px-5 py-2.5 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-40"
      >
        <AppIcon name="send" size={15} />
        {sending ? "Sending..." : "Submit ticket"}
      </button>
    </form>
  );
}
