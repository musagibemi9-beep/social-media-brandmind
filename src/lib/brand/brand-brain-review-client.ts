import type { BrandBrainAutoSetupResult } from "./brand-brain-auto-setup-types";

export interface PendingBrandBrainReview {
  analysisId: string;
  brandId: string;
  sourceMaterial: string;
  result: BrandBrainAutoSetupResult;
  status: "pending" | "reviewed" | "discarded";
  createdAt: string;
}

export async function requestBrandBrainReview(
  brandId: string,
  analysisId: string,
): Promise<PendingBrandBrainReview> {
  const response = await fetch(`/api/brand-brain/review?brandId=${encodeURIComponent(brandId)}&analysisId=${encodeURIComponent(analysisId)}`);
  const data = await response.json();
  if (!response.ok) throw new Error(typeof data?.error === "string" ? data.error : "Unable to load review.");
  return data as PendingBrandBrainReview;
}

export async function reviewBrandBrainAnalysis(
  brandId: string,
  analysisId: string,
  result: BrandBrainAutoSetupResult,
): Promise<void> {
  const response = await fetch("/api/brand-brain/review", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ brandId, analysisId, ...result }),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(typeof data?.error === "string" ? data.error : "Unable to save review.");
}
