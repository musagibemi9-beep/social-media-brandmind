"use client";

import { use, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { requestBrandBrainAutoSetup } from "@/lib/brand/brand-brain-auto-setup-client";
import type { BrandBrainAutoSetupResult } from "@/lib/brand/brand-brain-auto-setup-types";
import BrandBrainReview from "@/components/brand/BrandBrainReview";

type BrandBrainSetupPageProps = { params: Promise<{ brandId: string }>; searchParams: Promise<{ auto?: string }> };
type PendingReview = { analysisId: string; result: BrandBrainAutoSetupResult };
type SavedAnalysis = { analysisId: string; result: BrandBrainAutoSetupResult; status: string };

export default function BrandBrainSetupPage({ params, searchParams }: BrandBrainSetupPageProps) {
  const { brandId } = use(params);
  const query = use(searchParams);
  const router = useRouter();
  const [source, setSource] = useState("");
  const [review, setReview] = useState<PendingReview | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [autoStarted, setAutoStarted] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function loadAutomaticAnalysis() {
      setLoading(true);
      setError("");
      try {
        if (query.auto === "1") {
          const response = await fetch("/api/brand-brain/analyze-discovery", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ brandId }),
          });
          const data = await response.json() as SavedAnalysis & { error?: string };
          if (!response.ok) throw new Error(data.error ?? "Automatic Brand Intelligence failed.");
          if (!cancelled) {
            setReview({ analysisId: data.analysisId, result: data.result });
            router.replace(`/dashboard/brands/${brandId}/brain-setup`);
          }
          return;
        }
        const response = await fetch(`/api/brand-brain/review?brandId=${encodeURIComponent(brandId)}`);
        if (response.status === 404) return;
        const data = await response.json() as SavedAnalysis & { error?: string };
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
      const saved = await requestBrandBrainAutoSetup(brandId, source.slice(0, 30000));
      setReview({ analysisId: saved.analysisId, result: saved.result });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Analysis failed.");
    } finally { setLoading(false); }
  }

  return (
    <main className="mx-auto max-w-5xl p-6">
      <h1 className="text-2xl font-semibold">AI Brand Brain Setup</h1>
      <p className="mt-2 text-sm text-gray-600">Website Intelligence is analyzed automatically. Review and edit everything before it becomes trusted Brand Brain context.</p>
      {loading && <div className="mt-6 rounded-xl border bg-gray-50 p-5 text-sm">{query.auto === "1" ? "Analyzing your website intelligence…" : "Loading pending Brand Brain analysis…"}</div>}
      {error && <div className="mt-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</div>}
      {review && <BrandBrainReview brandId={brandId} analysisId={review.analysisId} initialResult={review.result} />}
      {!loading && !review && autoStarted && (
        <section className="mt-8 rounded-xl border bg-white p-6">
          <h2 className="font-semibold">Manual analysis</h2>
          <p className="mt-1 text-sm text-gray-600">Use this only when you want to analyze additional material outside the website scan.</p>
          <textarea value={source} onChange={(e) => setSource(e.target.value)} className="mt-4 min-h-40 w-full rounded-xl border p-4" placeholder="Paste additional brand material here…" />
          <button disabled={loading || !source.trim()} onClick={analyzeManual} className="mt-4 rounded-xl bg-black px-5 py-3 text-white disabled:opacity-50">{loading ? "Analyzing…" : "Analyze additional material"}</button>
        </section>
      )}
    </main>
  );
}
