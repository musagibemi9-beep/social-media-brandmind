"use client";

import { useState } from "react";
import AppIcon from "@/components/app-icon";

const CATEGORIES = [
  { value: "quota_confusion", label: "Quota or usage discrepancy" },
  { value: "upgrade_delay", label: "Pending upgrade review" },
  { value: "extension_expiry", label: "Extension expiry or scope" },
  { value: "plan_mismatch", label: "Plan tier mismatch" },
  { value: "other", label: "Other billing question" },
] as const;

export default function BillingInquiryForm({ workspaceId }: { workspaceId: string }) {
  const [category, setCategory] = useState<string>("quota_confusion");
  const [summary, setSummary] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [savedMsg, setSavedMsg] = useState("");

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (sending) return;
    setSending(true);
    setError("");
    setSavedMsg("");
    try {
      const res = await fetch("/api/billing/complaints", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ workspaceId, category, summary }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Unable to send inquiry.");
      setSavedMsg("Billing inquiry logged for admin review.");
      setSummary("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to send inquiry.");
    } finally {
      setSending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="mt-3 grid gap-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1 text-xs font-semibold">
          Inquiry topic
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="min-h-9 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900"
          >
            {CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </label>
        <div className="flex items-end text-xs text-slate-600">
          Billing &amp; quota cases appear directly in the Admin Operations Queue.
        </div>
      </div>
      <label className="grid gap-1 text-xs font-semibold">
        Describe your billing or quota question
        <textarea
          value={summary}
          onChange={(e) => setSummary(e.target.value)}
          rows={3}
          minLength={10}
          maxLength={1500}
          required
          placeholder="Explain the quota meter, pending upgrade, or extension you want reviewed."
          className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
        />
      </label>
      {error && (
        <p role="alert" className="rounded bg-rose-50 px-3 py-2 text-xs text-rose-800">
          {error}
        </p>
      )}
      {savedMsg && (
        <p role="status" className="rounded bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
          {savedMsg}
        </p>
      )}
      <div>
        <button
          type="submit"
          disabled={sending || summary.trim().length < 10}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-md bg-[#0F52BA] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
        >
          <AppIcon name="message-circle" size={14} />
          {sending ? "Submitting..." : "Send billing inquiry"}
        </button>
      </div>
    </form>
  );
}
