"use client";
import { useState } from "react";

export default function RequestUpgrade({
  workspaceId,
  planKey,
  requestType = "upgrade",
  requestKey,
  requestedUnits,
  notes,
  label,
  variant = "primary",
}: {
  workspaceId: string;
  planKey: "free" | "pro" | "plus" | "custom";
  requestType?: "upgrade" | "storage_package" | "extension" | "custom_plan" | "trial";
  requestKey?: string;
  requestedUnits?: number;
  notes?: string;
  label?: string;
  variant?: "primary" | "secondary";
}) {
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");

  async function request() {
    if (loading) return;
    setLoading(true);
    setStatus("");
    setError("");
    try {
      const response = await fetch("/api/billing/upgrade-request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workspaceId,
          planKey,
          requestType,
          requestKey,
          requestedUnits,
          notes,
        }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "Unable to send request.");
      setStatus(result.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Request could not be completed.");
    } finally {
      setLoading(false);
    }
  }

  const buttonText =
    label ??
    (requestType === "storage_package"
      ? "Request storage pack"
      : requestType === "extension"
        ? "Request add-on"
        : planKey === "custom"
          ? "Contact us"
          : "Request upgrade");

  const className =
    variant === "primary"
      ? "mt-3 w-full rounded-xl bg-[#6500D4] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#5200AA] disabled:opacity-50"
      : "mt-3 w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-[#0F52BA] transition hover:bg-slate-50 disabled:opacity-50";

  return (
    <div>
      <button
        type="button"
        disabled={loading || !workspaceId}
        onClick={request}
        className={className}
      >
        {loading ? "Sending request..." : buttonText}
      </button>
      {status && <p role="status" className="mt-2 text-xs leading-5 text-emerald-700">{status}</p>}
      {error && <p role="alert" className="mt-2 text-xs leading-5 text-rose-700">{error}</p>}
    </div>
  );
}
