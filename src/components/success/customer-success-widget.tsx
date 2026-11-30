"use client";

import Link from "next/link";
import { useState } from "react";
import AppIcon from "@/components/app-icon";
import type { SuccessRecommendation } from "@/lib/success/customer-success-engine";

export default function CustomerSuccessWidget({
  workspaceId,
  recommendations,
}: {
  workspaceId: string;
  recommendations: SuccessRecommendation[];
}) {
  const [hidden, setHidden] = useState<string[]>([]);
  const [voted, setVoted] = useState<Record<string, "helpful" | "not_helpful">>({});

  const visible = recommendations.filter((r) => !hidden.includes(r.key));
  if (!visible.length) return null;

  async function sendEvent(
    key: string,
    eventType: "recommendation_dismissed" | "recommendation_helpful" | "recommendation_not_helpful",
  ) {
    if (eventType === "recommendation_dismissed") {
      setHidden((prev) => [...prev, key]);
    } else {
      setVoted((prev) => ({
        ...prev,
        [key]: eventType === "recommendation_helpful" ? "helpful" : "not_helpful",
      }));
    }
    try {
      await fetch("/api/success/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ workspaceId, eventType, targetKey: key }),
      });
    } catch {
      // Non-blocking feedback logging
    }
  }

  return (
    <section className="ar-flow-panel" aria-label="Customer success next steps">
      <div className="ar-flow-section-head">
        <div>
          <h2>Recommended next steps</h2>
          <small>Free workflow actions prioritized from your live workspace signals</small>
        </div>
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        {visible.map((rec) => (
          <article key={rec.key} className="rounded-lg border border-slate-200 bg-white p-3 text-slate-900">
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="inline-flex items-center gap-1 rounded bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-[#0F52BA]">
                  {rec.isFreeOption ? "Free workflow" : "Capacity alert"}
                </span>
                <h3 className="mt-1.5 text-sm font-semibold">{rec.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => void sendEvent(rec.key, "recommendation_dismissed")}
                className="min-h-8 rounded border border-slate-200 px-2 text-xs text-slate-600 hover:bg-slate-50"
                aria-label={`Dismiss ${rec.title}`}
              >
                Dismiss
              </button>
            </div>
            <p className="mt-1.5 text-xs text-slate-600">{rec.explanation}</p>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <Link
                href={rec.actionHref}
                className="inline-flex min-h-8 items-center gap-1 rounded bg-[#0F52BA] px-3 py-1 text-xs font-semibold text-white"
              >
                <AppIcon name="arrow-right" size={13} /> {rec.actionLabel}
              </Link>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => void sendEvent(rec.key, "recommendation_helpful")}
                  className={`min-h-8 rounded border px-2 text-xs ${voted[rec.key] === "helpful" ? "border-emerald-600 bg-emerald-50 text-emerald-800" : "border-slate-200 text-slate-600"}`}
                >
                  Helpful
                </button>
                <button
                  type="button"
                  onClick={() => void sendEvent(rec.key, "recommendation_not_helpful")}
                  className={`min-h-8 rounded border px-2 text-xs ${voted[rec.key] === "not_helpful" ? "border-amber-600 bg-amber-50 text-amber-800" : "border-slate-200 text-slate-600"}`}
                >
                  Not helpful
                </button>
              </div>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
