"use server";

import { redirect } from "next/navigation";
import {
  approveDiscoveryFindingIntoKnowledge,
  setDiscoveryFindingReviewStatus,
  startBrandDiscovery,
  type CrawlMode,
  type ReviewStatus,
} from "@/lib/brand/brand-discovery-service";

export async function scanWebsiteAction(brandId: string, formData: FormData): Promise<void> {
  const mode = String(formData.get("mode") ?? "controlled") as CrawlMode;
  try {
    await startBrandDiscovery(brandId, mode === "full" ? "full" : "controlled");
  } catch {
    redirect(`/dashboard/brands/${brandId}/intelligence?error=scan`);
  }
  redirect(`/dashboard/brands/${brandId}/intelligence?scanned=1`);
}

export async function reviewFindingAction(brandId: string, findingId: string, status: ReviewStatus): Promise<void> {
  try {
    await setDiscoveryFindingReviewStatus(brandId, findingId, status);
  } catch {
    redirect(`/dashboard/brands/${brandId}/intelligence?error=review`);
  }
  redirect(`/dashboard/brands/${brandId}/intelligence?saved=1`);
}

export async function approveFindingAction(brandId: string, findingId: string): Promise<void> {
  try {
    await approveDiscoveryFindingIntoKnowledge(brandId, findingId);
  } catch {
    redirect(`/dashboard/brands/${brandId}/intelligence?error=approve`);
  }
  redirect(`/dashboard/brands/${brandId}/intelligence?saved=1`);
}
