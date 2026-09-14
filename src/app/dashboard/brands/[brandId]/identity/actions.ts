'use server';

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { upsertBrandIdentity } from "@/lib/brand/brand-identity-service";

function value(formData: FormData, name: string) {
  return String(formData.get(name) ?? "");
}

export async function saveBrandIdentityAction(
  brandId: string,
  formData: FormData,
) {
  try {
    await upsertBrandIdentity(brandId, {
      logoUrl: value(formData, "logoUrl"),
      primaryColor: value(formData, "primaryColor"),
      secondaryColor: value(formData, "secondaryColor"),
      accentColor: value(formData, "accentColor"),
      backgroundColor: value(formData, "backgroundColor"),
      textColor: value(formData, "textColor"),
      headingFont: value(formData, "headingFont"),
      bodyFont: value(formData, "bodyFont"),
      visualStyle: value(formData, "visualStyle"),
      imageryRules: value(formData, "imageryRules"),
      logoRules: value(formData, "logoRules"),
    });
  } catch {
    redirect(`/dashboard/brands/${brandId}/identity?error=save`);
  }

  revalidatePath(`/dashboard/brands/${brandId}/identity`);
  redirect(`/dashboard/brands/${brandId}/identity?saved=1`);
}
