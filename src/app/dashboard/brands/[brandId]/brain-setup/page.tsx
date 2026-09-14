"use client";

import { useState } from "react";
import { formatBrandBrainAutoSetupValue } from "@/lib/brand/brand-brain-auto-setup";

export default function BrandBrainSetupPage({ params }: { params: { brandId: string } }) {
  const [source, setSource] = useState("");
  const [result, setResult] = useState<unknown>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function analyze() {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/brand-brain/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ brandId: params.brandId, sourceMaterial: source }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Analysis failed.");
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
