"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import AppIcon from "@/components/app-icon";
import type { SuccessRecommendation } from "@/lib/success/customer-success-engine";

export default function CustomerSuccessWidget({
  workspaceId,
  recommendations,
  optedOutInitially = false,
}: {
  workspaceId: string;
  recommendations: SuccessRecommendation[];
  optedOutInitially?: boolean;
}) {
  const router = useRouter();
  const [hidden, setHidden] = useState<string[]>([]);
  const [optedOut, setOptedOut] = useState(optedOutInitially);
  const [voted, setVoted] = useState<Record<string, "helpful" | "not_helpful">>({});

  const visible = recommendations.filter((r) => !hidden.includes(r.key));

  async function sendEvent(
    rec: SuccessRecommendation | null,
    eventType:
      | "recommendation_dismissed"
      | "recommendation_helpful"
      | "recommendation_not_helpful"
      | "recommendation_accepted"
      | "recommendation_opt_out"
      | "recommendation_opt_in"
      | "recommendation_reset",
  ) {
    if (eventType === "recommendation_opt_out") {
      setOptedOut(true);
    } else if (eventType === "recommendation_opt_in") {
      setOptedOut(false);
    } else if (eventType === "recommendation_reset") {
      setOptedOut(false);
      setHidden([]);
    } else if (rec && eventType === "recommendation_dismissed") {
      setHidden((prev) => [...prev, rec.key]);
    } else if (rec && (eventType === "recommendation_helpful" || eventType === "recommendation_not_helpful")) {
      setVoted((prev) => ({
        ...prev,
        [rec.key]: eventType === "recommendation_helpful" ? "helpful" : "not_helpful",
      }));
    }
    try {
      await fetch("/api/success/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workspaceId,
          eventType,
          targetKey: rec?.key ?? "cse_all",
          triggerSignal: rec?.triggerSignal ?? eventType,
          reason: rec?.explanation ?? "User preference update",
          category: rec?.isFreeOption === false ? "capacity" : "workflow",
          isFreeOption: rec?.isFreeOption ?? true,
        }),
      });
      if (eventType === "recommendation_opt_in" || eventType === "recommendation_reset") {
        router.refresh();
      }
    } catch {
      // Non-blocking feedback logging
    }
  }

  if (optedOut) {
    return (
      <section className="ar-flow-panel" aria-label="Customer success next steps paused">
        <div className="ar-flow-notice" role="status">
          <AppIcon name="eye-off" size={16} />
          <div>
            <strong>Recommended tips are paused</strong>
            <small>Resume workflow guidance whenever you want or update your onboarding goals.</small>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void sendEvent(null, "recommendation_opt_in")}
              className="inline-flex min-h-9 items-center gap-1 rounded bg-[#6500D4] px-3 text-xs font-semibold text-white"
            >
              Resume tips
            </button>
            <Link
              href="/dashboard/onboarding?mode=edit&step=goals"
              className="inline-flex min-h-9 items-center gap-1 rounded border border-slate-200 px-3 text-xs font-semibold text-slate-700"
            >
              Edit preferences
            </Link>
          </div>
        </div>
      </section>
    );
  }

  if (!visible.length) return null;

  return (
    <section className="ar-flow-panel" aria-label="Customer success next steps">
      <div className="ar-flow-section-head">
        <div>
          <h2>Recommended next steps</h2>
          <small>Free workflow actions prioritized from your profile and live workspace signals</small>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/dashboard/onboarding?mode=edit&step=goals"
            className="inline-flex min-h-9 items-center gap-1 rounded border border-slate-200 px-2.5 text-xs text-slate-700 hover:bg-slate-50"
          >
            <AppIcon name="sliders-horizontal" size={12} /> Edit preferences
          </Link>
          <button
            type="button"
            onClick={() => void sendEvent(null, "recommendation_opt_out")}
            className="inline-flex min-h-9 items-center gap-1 rounded border border-slate-200 px-2.5 text-xs text-slate-600 hover:bg-slate-50"
          >
            <AppIcon name="eye-off" size={12} /> Pause tips
          </button>
        </div>
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        {visible.map((rec) => (
          <article key={rec.key} className="rounded-lg border border-slate-200 bg-white p-3 text-slate-900">
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="inline-flex items-center gap-1 rounded bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-[#6500D4]">
                  {rec.isFreeOption ? "Free workflow" : "Capacity alert"}
                </span>
                <h3 className="mt-1.5 text-sm font-semibold">{rec.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => void sendEvent(rec, "recommendation_dismissed")}
                className="inline-flex min-h-9 items-center gap-1 rounded border border-slate-200 px-2 text-xs text-slate-600 hover:bg-slate-50"
                aria-label={`Dismiss ${rec.title}`}
              >
                <AppIcon name="x" size={12} /> Dismiss
              </button>
            </div>
            <p className="mt-1.5 text-xs text-slate-600">{rec.explanation}</p>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <Link
                href={rec.actionHref}
                onClick={() => void sendEvent(rec, "recommendation_accepted")}
                className="inline-flex min-h-9 items-center gap-1 rounded bg-[#6500D4] px-3 py-1 text-xs font-semibold text-white hover:bg-[#5200AA]"
              >
                <AppIcon name="arrow-right" size={13} /> {rec.actionLabel}
              </Link>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => void sendEvent(rec, "recommendation_helpful")}
                  className={`inline-flex min-h-9 items-center gap-1 rounded border px-2 text-xs ${voted[rec.key] === "helpful" ? "border-emerald-600 bg-emerald-50 text-emerald-800" : "border-slate-200 text-slate-600"}`}
                >
                  <AppIcon name="check" size={12} /> Helpful
                </button>
                <button
                  type="button"
                  onClick={() => void sendEvent(rec, "recommendation_not_helpful")}
                  className={`inline-flex min-h-9 items-center gap-1 rounded border px-2 text-xs ${voted[rec.key] === "not_helpful" ? "border-amber-600 bg-amber-50 text-amber-800" : "border-slate-200 text-slate-600"}`}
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
