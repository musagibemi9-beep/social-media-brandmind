"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function AnalyticsSyncButton({ disabledReason }: { disabledReason?: string }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const router = useRouter();

  async function sync() {
    if (busy || disabledReason) return;
    setBusy(true);
    setMessage("");

    try {
      const response = await fetch("/api/analytics/social-performance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ limit: 40 }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Performance sync failed.");

      const synced = typeof result.synced === "number" ? result.synced : 0;
      const failed = typeof result.failed === "number" ? result.failed : 0;
      const unsupported = typeof result.unsupported === "number" ? result.unsupported : 0;
      const unavailable = typeof result.unavailable === "number" ? result.unavailable : 0;
      setMessage(
        synced
          ? `Synced ${synced} post${synced === 1 ? "" : "s"}${failed ? `; ${failed} failed` : ""}${unavailable ? `; ${unavailable} unavailable` : ""}${unsupported ? `; ${unsupported} unsupported` : ""}.`
          : failed
            ? `No posts synced; ${failed} provider request${failed === 1 ? "" : "s"} failed${unavailable ? `; ${unavailable} unavailable` : ""}.`
            : unavailable
              ? `${unavailable} published post${unavailable === 1 ? " is" : "s are"} no longer available at the provider.`
              : unsupported
                ? `No supported published posts found; ${unsupported} unsupported.`
                : "No published posts need performance syncing yet.",
      );
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Performance sync failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <span className="inline-flex flex-col items-start gap-1">
      <button
        type="button"
        onClick={sync}
        disabled={busy || Boolean(disabledReason)}
        aria-describedby={disabledReason ? "bm-sync-disabled-reason" : undefined}
        className="bm-analytics-secondary disabled:cursor-not-allowed disabled:opacity-60"
      >
        {busy ? "Syncing performance…" : "↻ Sync performance"}
      </button>
      {disabledReason && <small id="bm-sync-disabled-reason" className="max-w-72 text-left text-[11px] font-medium text-amber-100">{disabledReason}</small>}
      {message ? <small className="max-w-72 text-left text-[11px] text-slate-500">{message}</small> : null}
    </span>
  );
}
