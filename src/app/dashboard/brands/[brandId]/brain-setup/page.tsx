"use client";

import { use, useState } from "react";
import { formatBrandBrainAutoSetupValue } from "@/lib/brand/brand-brain-auto-setup-format";
import { requestBrandBrainAutoSetup } from "@/lib/brand/brand-brain-auto-setup-client";
import type { BrandBrainAutoSetupResult } from "@/lib/brand/brand-brain-auto-setup-types";

type BrandBrainSetupPageProps = {
  params: Promise<{ brandId: string }>;
};

export default function BrandBrainSetupPage({ params }: BrandBrainSetupPageProps) {
  const { brandId } = use(params);
  const [source, setSource] = useState("");
  const [result, setResult] = useState<BrandBrainAutoSetupResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function analyze() {
    setLoading(true);
    setError("");
    try {
      const data = await requestBrandBrainAutoSetup(brandId, source.slice(0, 30000));
      setResult(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Analysis failed.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="mx-auto max-w-4xl p-6">
      <h1 className="text-2xl font-semibold">AI Brand Brain Setup</h1>
      <p className="mt-2 text-sm text-gray-600">
        Paste your website/about material or other approved brand material. AI will analyze the brand profile, colors, fonts, visual rules and knowledge for your review.
      </p>
      <textarea
        value={source}
        onChange={(e) => setSource(e.target.value)}
        className="mt-6 min-h-56 w-full rounded-xl border p-4"
        placeholder="Paste brand material here..."
      />
      <button
        disabled={loading || !source.trim()}
        onClick={analyze}
        className="mt-4 rounded-xl bg-black px-5 py-3 text-white disabled:opacity-50"
      >
        {loading ? "Analyzing…" : "Analyze with AI"}
      </button>
      {error && <p className="mt-4 text-sm text-red-600">{error}</p>}
      {result && (
        <pre className="mt-6 max-h-[600px] overflow-auto rounded-xl border bg-gray-50 p-4 text-xs">
          {formatBrandBrainAutoSetupValue(result)}
        </pre>
      )}
    </main>
  );
}
