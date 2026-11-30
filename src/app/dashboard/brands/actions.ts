"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { validateBrandForm, type BrandFormInput } from "@/lib/brand/brand-validation";
import {
  BrandQuotaError,
  createBrandInWorkspace,
  createWorkspaceAndBrand,
  getActiveWorkspace,
  listMyWorkspacesAndBrands,
} from "@/lib/workspaces/workspace-service";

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

  const setup = formData.get("setup") === "1";
  const createMode = String(formData.get("workspaceMode") ?? "active");
  const failurePath = `/dashboard/brands?${setup ? "setup=1&" : ""}error=`;
  let validated: ReturnType<typeof validateBrandForm>;
  try {
    validated = validateBrandForm(input);
  } catch {
    redirect(`${failurePath}invalid`);
  }

  let next = "/dashboard/brands?created=1";
  try {
    const workspaces = await listMyWorkspacesAndBrands();
    const activeWorkspace = await getActiveWorkspace(workspaces);
    const created =
      activeWorkspace && createMode !== "new_workspace"
        ? await createBrandInWorkspace(activeWorkspace.id, validated)
        : await createWorkspaceAndBrand(validated);

    if (setup) {
      (await cookies()).set("brandmind_workspace_id", created.workspace.id, { path: "/", httpOnly: true, sameSite: "lax" });
      next = `/dashboard/social-accounts?brandId=${encodeURIComponent(created.brand.id)}&setup=1`;
    }
    revalidatePath("/dashboard");
    revalidatePath("/dashboard/brands");
  } catch (err) {
    if (err instanceof BrandQuotaError) {
      redirect(`${failurePath}limit`);
    }
    redirect(`${failurePath}create`);
  }

  redirect(next);
}
