"use server";

import { redirect } from "next/navigation";
import { updateBrandProfile } from "@/lib/brand/brand-profile-service";

export async function saveBrandProfileAction(brandId: string, formData: FormData): Promise<void> {
  try {
    await updateBrandProfile(brandId, {
      websiteUrl: String(formData.get("websiteUrl") ?? ""),
      mission: String(formData.get("mission") ?? ""),
      vision: String(formData.get("vision") ?? ""),
      audience: String(formData.get("audience") ?? ""),
      positioning: String(formData.get("positioning") ?? ""),
      toneOfVoice: String(formData.get("toneOfVoice") ?? ""),
      values: String(formData.get("values") ?? ""),
      contentPillars: String(formData.get("contentPillars") ?? ""),
      preferredVocabulary: String(formData.get("preferredVocabulary") ?? ""),
      prohibitedVocabulary: String(formData.get("prohibitedVocabulary") ?? ""),
    });
  } catch {
    redirect(`/dashboard/brands/${brandId}/profile?error=save`);
  }
  redirect(`/dashboard/brands/${brandId}?saved=profile`);
}
