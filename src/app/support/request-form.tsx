"use client";

import { useState } from "react";

const TOPICS = [
  ["account", "Account and sign-in"],
  ["publishing", "Publishing and connections"],
  ["scheduling", "Scheduling and calendar"],
  ["privacy", "Data and privacy"],
  ["billing", "Billing and subscriptions"],
  ["other", "Other question"],
] as const;

export default function SupportRequestForm() {
  const [category, setCategory] = useState<string>("publishing");
  const [message, setMessage] = useState("");
  const [replyEmail, setReplyEmail] = useState("");
  const [error, setError] = useState("");
  const [savedId, setSavedId] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending) return;
    setSending(true); setError(""); setSavedId(null);
    try {
      const res = await fetch("/api/support", {
        method:"POST",
        headers: { "Content-Type":"application/json" },
        body: JSON.stringify({ category, message, replyEmail: replyEmail || undefined }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Unable to send request.");
      setSavedId(data.requestId);
      setMessage("");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to send request.");
    } finally { setSending(false); }
  }
  return <form onSubmit={submit} className="space-y-4">
    <div>
      <label htmlFor="support-topic" className="mb-1 block text-sm font-semibold text-slate-800">What do you need help with?</label>
      <select id="support-topic" value={category} onChange={event=>setCategory(event.target.value)}
        className="w-full rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-900 focus:border-blue-700 focus:outline-none">
        {TOPICS.map(([value,label])=><option key={value} value={value}>{label}</option>)}
      </select>
    </div>
    <div>
      <label htmlFor="support-message" className="mb-1 block text-sm font-semibold text-slate-800">Describe the issue</label>
      <textarea id="support-message" value={message} onChange={event=>setMessage(event.target.value)}
        required minLength={20} maxLength={2400} rows={5}
        placeholder="What were you trying to do? What happened instead? Include an error message if one was shown."
        className="w-full rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-900 focus:border-blue-700 focus:outline-none" />
      <p className="mt-1 text-xs text-slate-500">20–2400 characters. Never include passwords, API keys or social access tokens.</p>
    </div>
    <div>
      <label htmlFor="support-reply-email" className="mb-1 block text-sm font-semibold text-slate-800">Reply email (optional)</label>
      <input id="support-reply-email" type="email" maxLength={254} value={replyEmail} onChange={event=>setReplyEmail(event.target.value)}
        placeholder="Only needed if your account has no email address"
        className="w-full rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-900 focus:border-blue-700 focus:outline-none" />
      <p className="mt-1 text-xs text-slate-500">If your account has an email, we use that for replies.</p>
    </div>
    {error ? <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-800">{error}</p> : null}
    {savedId ? <p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">Support request received. Reference: {savedId}. The BrandMind team can review it from the support inbox.</p> : null}
    <button type="submit" disabled={sending || message.trim().length < 20}
      className="rounded-xl bg-[#1B3764] px-5 py-3 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-40">
      {sending ? "Sending..." : "Submit support request"}
    </button>
  </form>;
}
