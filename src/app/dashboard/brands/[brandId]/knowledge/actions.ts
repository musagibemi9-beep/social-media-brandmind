"use server";

import { redirect } from "next/navigation";
import {
  createBrandKnowledge,
  deleteBrandKnowledge,
  restoreBrandKnowledgeVersion,
  setBrandKnowledgeReviewStatus,
  updateBrandKnowledge,
  type KnowledgeReviewStatus,
  type KnowledgeSourceType,
} from "@/lib/brand/brand-knowledge-service";

function input(formData: FormData, name: string): string {
  return String(formData.get(name) ?? "");
}

export async function createKnowledgeAction(brandId: string, formData: FormData): Promise<void> {
  try {
    await createBrandKnowledge(brandId, {
      title: input(formData, "title"),
      knowledgeType: input(formData, "knowledgeType"),
      content: input(formData, "content"),
      sourceUrl: input(formData, "sourceUrl"),
      sourceType: input(formData, "sourceType") as KnowledgeSourceType,
      reviewStatus: input(formData, "reviewStatus") as KnowledgeReviewStatus,
    });
  } catch {
    redirect(`/dashboard/brands/${brandId}/knowledge?error=create`);
  }
  redirect(`/dashboard/brands/${brandId}/knowledge?saved=1`);
}

export async function updateKnowledgeAction(brandId: string, knowledgeId: string, formData: FormData): Promise<void> {
  try {
    await updateBrandKnowledge(brandId, knowledgeId, {
      title: input(formData, "title"),
      knowledgeType: input(formData, "knowledgeType"),
      content: input(formData, "content"),
      sourceUrl: input(formData, "sourceUrl"),
      sourceType: input(formData, "sourceType") as KnowledgeSourceType,
      reviewStatus: input(formData, "reviewStatus") as KnowledgeReviewStatus,
      changeReason: input(formData, "changeReason"),
    });
  } catch {
    redirect(`/dashboard/brands/${brandId}/knowledge?error=update`);
  }
  redirect(`/dashboard/brands/${brandId}/knowledge?saved=1`);
}

export async function restoreKnowledgeVersionAction(
  brandId: string,
  knowledgeId: string,
  versionId: string,
): Promise<void> {
  try {
    await restoreBrandKnowledgeVersion(brandId, knowledgeId, versionId);
  } catch {
    redirect(`/dashboard/brands/${brandId}/knowledge?error=restore`);
  }
  redirect(`/dashboard/brands/${brandId}/knowledge?saved=1`);
}

export async function reviewKnowledgeAction(
  brandId: string,
  knowledgeId: string,
  reviewStatus: KnowledgeReviewStatus,
): Promise<void> {
  try {
    await setBrandKnowledgeReviewStatus(brandId, knowledgeId, reviewStatus);
  } catch {
    redirect(`/dashboard/brands/${brandId}/knowledge?error=review`);
  }
  redirect(`/dashboard/brands/${brandId}/knowledge?saved=1`);
}

export async function deleteKnowledgeAction(brandId: string, knowledgeId: string): Promise<void> {
  try {
    await deleteBrandKnowledge(brandId, knowledgeId);
  } catch {
    redirect(`/dashboard/brands/${brandId}/knowledge?error=delete`);
  }
  redirect(`/dashboard/brands/${brandId}/knowledge?saved=1`);
}
