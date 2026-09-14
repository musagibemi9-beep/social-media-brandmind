import type { BrandBrainAutoSetupResult } from "./brand-brain-auto-setup-types";
import type { PendingBrandBrain } from "./brand-brain-persistence";

export async function saveBrandBrainAnalysis(
  brandId: string,
  sourceMaterial: string,
  result: BrandBrainAutoSetupResult,
): Promise<PendingBrandBrain> {
  const response = await fetch("/api/brand-brain/analyze", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ brandId, sourceMaterial, result }),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(typeof data?.error === "string" ? data.error : "Unable to save analysis.");
  return data as PendingBrandBrain;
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
