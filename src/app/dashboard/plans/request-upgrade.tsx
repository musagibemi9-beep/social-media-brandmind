"use client";
import { useState } from "react";

export default function RequestUpgrade({
  workspaceId,
  planKey,
}: {
  workspaceId: string;
  planKey: "pro" | "plus" | "custom";
}) {
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState("");

  async function request() {
    if (loading) return;
    setLoading(true);
    setStatus("");
    try {
      const response = await fetch("/api/billing/upgrade-request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ workspaceId, planKey }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "Unable to send request.");
      setStatus(result.message);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Request could not be completed.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <button
        type="button"
        disabled={loading || !workspaceId}
        onClick={request}
        className="mt-4 w-full rounded-xl border border-[#D4A63A] bg-[#0F52BA] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#0B3E8F] disabled:opacity-50"
      >
        {loading ? "Sending request..." : planKey === "custom" ? "Contact us" : "Request upgrade"}
      </button>
      {status && <p role="status" className="mt-2 text-xs leading-5 text-slate-600">{status}</p>}
    </div>
  );
}
