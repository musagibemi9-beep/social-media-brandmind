"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { validateBrandForm, type BrandFormInput } from "@/lib/brand/brand-validation";
import { createWorkspaceAndBrand } from "@/lib/workspaces/workspace-service";

export async function createBrandAction(formData: FormData): Promise<void> {
  const input: BrandFormInput = {
    name: String(formData.get("name") ?? ""),
    websiteUrl: String(formData.get("websiteUrl") ?? ""),
    mission: String(formData.get("mission") ?? ""),
    vision: String(formData.get("vision") ?? ""),
    audience: String(formData.get("audience") ?? ""),
    positioning: String(formData.get("positioning") ?? ""),
    toneOfVoice: String(formData.get("toneOfVoice") ?? ""),
    values: String(formData.get("values") ?? ""),
    contentPillars: String(formData.get("contentPillars") ?? ""),
  };

  let next = "/dashboard/brands?created=1";
  try {
    const validated = validateBrandForm(input);
    const created = await createWorkspaceAndBrand(validated);
    if (formData.get("setup") === "1") {
      (await cookies()).set("brandmind_workspace_id", created.workspace.id, {path:"/",httpOnly:true,sameSite:"lax"});
      next = `/dashboard/social-accounts?brandId=${encodeURIComponent(created.brand.id)}`;
    }
    revalidatePath("/dashboard");
    revalidatePath("/dashboard/brands");
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to create brand.";
    redirect(`/dashboard/brands?error=${encodeURIComponent(message)}`);
  }

  redirect(next);
}
