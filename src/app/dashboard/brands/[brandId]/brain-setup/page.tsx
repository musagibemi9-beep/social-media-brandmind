"use client";

import { use, useState } from "react";
import { requestBrandBrainAutoSetup } from "@/lib/brand/brand-brain-auto-setup-client";
import type { BrandBrainAutoSetupResult } from "@/lib/brand/brand-brain-auto-setup-types";
import BrandBrainReview from "@/components/brand/BrandBrainReview";
import { reviewBrandBrainAnalysis } from "@/lib/brand/brand-brain-review-client";

type BrandBrainSetupPageProps = { params: Promise<{ brandId: string }> };

type PendingReview = { analysisId: string; result: BrandBrainAutoSetupResult };

export default function BrandBrainSetupPage({ params }: BrandBrainSetupPageProps) {
  const { brandId } = use(params);
  const [source, setSource] = useState("");
  const [review, setReview] = useState<PendingReview | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function analyze() {
    setLoading(true);
    setError("");
    try {
      const saved = await requestBrandBrainAutoSetup(brandId, source.slice(0, 30000));
      setReview({ analysisId: (saved as unknown as { analysisId: string }).analysisId, result: (saved as unknown as { result: BrandBrainAutoSetupResult }).result });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Analysis failed.");
    } finally { setLoading(false); }
  }

  return (
    <main className="mx-auto max-w-5xl p-6">
      <h1 className="text-2xl font-semibold">AI Brand Brain Setup</h1>
      <p className="mt-2 text-sm text-gray-600">AI analyzes your approved brand material. Review and edit everything before it becomes trusted Brand Brain context.</p>
      <textarea value={source} onChange={(e) => setSource(e.target.value)} className="mt-6 min-h-56 w-full rounded-xl border p-4" placeholder="Paste brand material here..." />
      <button disabled={loading || !source.trim()} onClick={analyze} className="mt-4 rounded-xl bg-black px-5 py-3 text-white disabled:opacity-50">{loading ? "Analyzing…" : "Analyze with AI"}</button>
      {error && <p className="mt-4 text-sm text-red-600">{error}</p>}
      {review && <BrandBrainReview brandId={brandId} analysisId={review.analysisId} initialResult={review.result} />}
    </main>
  );
}
