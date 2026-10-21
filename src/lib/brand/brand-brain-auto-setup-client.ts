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
  onProgress?: (message: string) => void,
): Promise<SavedBrandBrainAnalysis> {
  if (!sourceMaterial.trim()) throw new Error("Source material is required.");

  onProgress?.("Loading approved Brand Brain context…");
  const contextResponse = await fetch("/api/ai/decision", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ brandId, mode: "context" }),
  });
  const contextPayload = await contextResponse.json() as { knownContext?: Record<string, unknown>; error?: string };
  if (!contextResponse.ok || !contextPayload.knownContext) {
    throw new Error(contextPayload.error || "Approved brand context could not be loaded.");
  }

  onProgress?.("Starting the browser-local language model…");
  const result = await new Promise<BrandBrainAutoSetupResult>((resolve, reject) => {
    const worker = new Worker("/ai/local-reasoner.worker.js", { type: "module" });
    let settled = false;
    const finish = (callback: () => void) => {
      if (settled) return;
      settled = true;
      worker.terminate();
      callback();
    };
    worker.onmessage = (event: MessageEvent<{
      type: "progress" | "brand_analysis_result" | "error";
      message?: string;
      result?: BrandBrainAutoSetupResult;
    }>) => {
      const message = event.data;
      if (message.type === "progress") {
        onProgress?.(message.message || "Analyzing brand material locally…");
      } else if (message.type === "brand_analysis_result" && message.result) {
        finish(() => resolve(message.result as BrandBrainAutoSetupResult));
      } else if (message.type === "error") {
        finish(() => reject(new Error(message.message || "Local Brand Brain analysis failed.")));
      } else {
        finish(() => reject(new Error("The local model returned an unexpected Brand Brain response.")));
      }
    };
    worker.onerror = () => finish(() => reject(new Error("The local AI worker could not run. Check browser compatibility and reload BrandMind.")));
    worker.postMessage({
      task: "analyze_brand",
      input: { sourceMaterial: sourceMaterial.slice(0, 30000) },
      knownContext: contextPayload.knownContext,
    });
  });

  onProgress?.("Saving the analysis for your review…");
  const response = await fetch("/api/brand-brain/analyze", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ brandId, sourceMaterial: sourceMaterial.slice(0, 30000), result }),
  });
  const data = await response.json() as SavedBrandBrainAnalysis & { error?: string };
  if (!response.ok) {
    throw new Error(typeof data?.error === "string" ? data.error : "Unable to save Brand Brain analysis.");
  }
  return data;
}
