"use client";

import { use, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { requestBrandBrainAutoSetup, type SavedBrandBrainAnalysis } from "@/lib/brand/brand-brain-auto-setup-client";
import type { BrandBrainAutoSetupResult } from "@/lib/brand/brand-brain-auto-setup-types";
import BrandBrainReview from "@/components/brand/BrandBrainReview";

type BrandBrainSetupPageProps = { params: Promise<{ brandId: string }>; searchParams: Promise<{ auto?: string }> };
type PendingReview = { analysisId: string; result: BrandBrainAutoSetupResult };

export default function BrandBrainSetupPage({ params, searchParams }: BrandBrainSetupPageProps) {
  const { brandId } = use(params);
  const query = use(searchParams);
  const router = useRouter();
  const [source, setSource] = useState("");
  const [review, setReview] = useState<PendingReview | null>(null);
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");
  const [autoStarted, setAutoStarted] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function loadAutomaticAnalysis() {
      setLoading(true);
      setError("");
      try {
        if (query.auto === "1") {
          setProgress("Collecting website intelligence material…");
          const materialResponse = await fetch("/api/brand-brain/analyze-discovery", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ brandId }),
          });
          const materialPayload = await materialResponse.json() as { sourceMaterial?: string; error?: string };
          if (!materialResponse.ok || !materialPayload.sourceMaterial) {
            throw new Error(materialPayload.error ?? "Website intelligence material could not be loaded.");
          }
          const data = await requestBrandBrainAutoSetup(brandId, materialPayload.sourceMaterial, setProgress);
          if (!cancelled) {
            setReview({ analysisId: data.analysisId, result: data.result });
            router.replace(`/dashboard/brands/${brandId}/brain-setup`);
          }
          return;
        }
        const response = await fetch(`/api/brand-brain/review?brandId=${encodeURIComponent(brandId)}`);
        if (response.status === 404) return;
        const data = await response.json() as SavedBrandBrainAnalysis & { error?: string };
        if (!response.ok) throw new Error(data.error ?? "Unable to load Brand Brain review.");
        if (!cancelled && data.status === "pending") setReview({ analysisId: data.analysisId, result: data.result });
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : "Unable to load Brand Brain analysis.");
      } finally {
        if (!cancelled) {
          setLoading(false);
          setAutoStarted(true);
        }
      }
    }
    void loadAutomaticAnalysis();
    return () => { cancelled = true; };
  }, [brandId, query.auto, router]);

  async function analyzeManual() {
    setLoading(true);
    setError("");
    try {
      const saved = await requestBrandBrainAutoSetup(brandId, source.slice(0, 30000), setProgress);
      setReview({ analysisId: saved.analysisId, result: saved.result });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Analysis failed.");
    } finally { setLoading(false); setProgress(""); }
  }

  return (
    <main className="bm-brand-detail-page min-h-[calc(100vh-4.25rem)] bg-[radial-gradient(circle_at_78%_0%,rgba(124,58,237,.14),transparent_30rem),radial-gradient(circle_at_10%_20%,rgba(34,211,238,.05),transparent_25rem)] px-4 py-6 text-white sm:px-6 lg:px-8 lg:py-8">
      <div className="bm-brand-detail-hero rounded-[28px] border border-white/[0.08] bg-[linear-gradient(135deg,rgba(124,58,237,.16),rgba(255,255,255,.025)_52%,rgba(34,211,238,.06))] p-6 shadow-[0_26px_80px_rgba(0,0,0,.18)] sm:p-8"><p className="text-[10px] font-bold uppercase tracking-[0.2em] text-violet-200/35">Brand Brain</p><h1 className="mt-2 text-3xl font-semibold tracking-[-0.045em] sm:text-4xl">AI Brand Brain Setup</h1>
      <p className="mt-3 max-w-3xl text-sm leading-6 text-white/40">Website Intelligence is analyzed automatically. Review and edit everything before it becomes trusted Brand Brain context.</p></div>
      {loading && <div className="mt-5 rounded-2xl border border-white/[0.08] bg-white/[0.025] p-5 text-sm text-white/50 shadow-[0_18px_50px_rgba(0,0,0,.12)]">{progress || (query.auto === "1" ? "Analyzing your website intelligence locally…" : "Loading pending Brand Brain analysis…")}</div>}
      {error && <div className="mt-5 rounded-2xl border border-red-300/15 bg-red-400/[0.07] p-4 text-sm text-red-200">{error}</div>}
      {review && <BrandBrainReview brandId={brandId} analysisId={review.analysisId} initialResult={review.result} />}
      {!loading && !review && autoStarted && (
        <section className="mt-6 rounded-[24px] border border-white/[0.08] bg-white/[0.025] p-6 shadow-[0_20px_60px_rgba(0,0,0,.13)]">
          <h2 className="text-lg font-semibold text-white/90">Manual analysis</h2>
          <p className="mt-2 text-sm leading-6 text-white/35">Use this only when you want to analyze additional material outside the website scan.</p>
          <textarea value={source} onChange={(e) => setSource(e.target.value)} className="mt-4 min-h-40 w-full rounded-xl border border-white/[0.09] bg-white/[0.035] p-4 text-sm text-white outline-none placeholder:text-white/20 transition focus:border-violet-300/40 focus:bg-white/[0.05]" placeholder="Paste additional brand material here…" />
          <button disabled={loading || !source.trim()} onClick={analyzeManual} className="mt-4 rounded-xl bg-white px-5 py-3 text-sm font-bold text-zinc-950 transition hover:bg-zinc-100 disabled:opacity-50">{loading ? "Analyzing…" : "Analyze additional material"}</button>
        </section>
      )}
    </main>
  );
}
