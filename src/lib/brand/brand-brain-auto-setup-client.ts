import type { BrandBrainAutoSetupResult } from "./brand-brain-auto-setup-types";

export interface SavedBrandBrainAnalysis {
  analysisId: string;
  brandId: string;
  sourceMaterial: string;
  result: BrandBrainAutoSetupResult;
  status: "pending" | "reviewed" | "discarded";
  createdAt: string;
}

export async function requestBrandBrainAutoSetup(
  brandId: string,
  sourceMaterial: string,
): Promise<SavedBrandBrainAnalysis> {
  const response = await fetch("/api/brand-brain/analyze", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ brandId, sourceMaterial }),
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(typeof data?.error === "string" ? data.error : "Analysis failed.");
  }

  return data as SavedBrandBrainAnalysis;
}
