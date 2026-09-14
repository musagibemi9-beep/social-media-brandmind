import type { BrandBrainAutoSetupResult } from "./brand-brain-auto-setup-types";

export async function requestBrandBrainAutoSetup(
  brandId: string,
  sourceMaterial: string,
): Promise<BrandBrainAutoSetupResult> {
  const response = await fetch("/api/brand-brain/analyze", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ brandId, sourceMaterial }),
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(typeof data?.error === "string" ? data.error : "Analysis failed.");
  }

  return data as BrandBrainAutoSetupResult;
}
