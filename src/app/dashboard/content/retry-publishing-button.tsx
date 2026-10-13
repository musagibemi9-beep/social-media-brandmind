"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function RetryPublishingButton({ targetId }: { targetId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function retry() {
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/publishing/retry", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetId }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || "Could not queue this post for retry.");
      setMessage("Queued · automatic publishing checks every minute");
      window.setTimeout(() => router.refresh(), 1800);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Retry failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-3 flex flex-wrap items-center gap-3">
      <button
        type="button"
        onClick={retry}
        disabled={busy || message.startsWith("Queued")}
        className="rounded-xl bg-white px-3.5 py-2 text-xs font-bold text-zinc-950 transition hover:bg-zinc-100 disabled:cursor-wait disabled:opacity-50"
      >
        {busy ? "Queueing…" : message.startsWith("Queued") ? "Queued" : "Retry publishing"}
      </button>
      {message && <p role="status" className="text-xs leading-5 text-white/60">{message}</p>}
    </div>
  );
}
