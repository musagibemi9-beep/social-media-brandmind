"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function ContentLibraryActions({
  contentId,
  evergreenEnabled = false,
  status,
}: {
  contentId: string;
  evergreenEnabled?: boolean;
  status?: string;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const router = useRouter();

  async function stopEvergreen() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/publishing/evergreen", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contentId,
          cancelQueuedTargets: status === "scheduled",
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Unable to stop Evergreen automation.");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to stop Evergreen automation.");
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!window.confirm("Delete this item from BrandMind? Published posts will remain on the social platform.")) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/content?contentId=${encodeURIComponent(contentId)}`, { method: "DELETE" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Unable to delete this item.");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to delete this item.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {evergreenEnabled && (
        <button
          type="button"
          disabled={busy}
          onClick={() => void stopEvergreen()}
          className="rounded-xl border border-amber-300/25 bg-amber-400/10 px-3.5 py-2.5 text-xs font-semibold text-amber-200 hover:bg-amber-400/20 disabled:opacity-50"
        >
          {busy ? "Stopping…" : status === "scheduled" ? "Stop Evergreen & queue" : "Stop Evergreen"}
        </button>
      )}
      <button type="button" disabled={busy} onClick={() => void remove()} className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50">
        {busy ? "Deleting…" : "Delete"}
      </button>
      {error && <span role="alert" className="text-xs text-red-600">{error}</span>}
    </div>
  );
}
