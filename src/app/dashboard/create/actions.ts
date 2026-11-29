"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getActiveWorkspace, listMyWorkspacesAndBrands } from "@/lib/workspaces/workspace-service";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const IDEA_STATUSES = new Set(["open", "parked", "archived", "used"]);

function back(status: string): never {
  redirect("/dashboard/create?tab=ideas&ideaStatus=" + encodeURIComponent(status));
}

export async function createArstarIdea(form: FormData) {
  const client = await createClient();
  const { data: claims, error } = await client.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (error || !userId) redirect("/login");

  const workspace = await getActiveWorkspace(await listMyWorkspacesAndBrands());
  const brandId = String(form.get("brandId") ?? "");
  const brand = workspace?.brands.find((b) => b.id === brandId && b.status !== "archived");
  if (!workspace || !brand || !UUID.test(brandId)) back("invalid");

  const title = String(form.get("title") ?? "").trim().slice(0, 180);
  const body = String(form.get("body") ?? "").trim().slice(0, 4000);
  const tagsRaw = String(form.get("tags") ?? "");
  const tags = tagsRaw
    .split(/[,\s]+/)
    .map((t) => t.replace(/^#/, "").trim().slice(0, 32))
    .filter(Boolean)
    .slice(0, 8);

  if (title.length < 2) back("invalid");

  const { error: insertError } = await client.from("arstar_ideas").insert({
    brand_id: brand.id,
    workspace_id: workspace.id,
    title,
    body: body || null,
    source: "manual",
    tags,
    status: "open",
    created_by: userId,
  });

  if (insertError) back("failed");
  revalidatePath("/dashboard/create");
  back("created");
}

export async function updateArstarIdeaStatus(form: FormData) {
  const client = await createClient();
  const { data: claims, error } = await client.auth.getClaims();
  if (error || !claims?.claims?.sub) redirect("/login");

  const workspace = await getActiveWorkspace(await listMyWorkspacesAndBrands());
  const ideaId = String(form.get("ideaId") ?? "");
  const nextStatus = String(form.get("nextStatus") ?? "");
  if (!workspace || !UUID.test(ideaId) || !IDEA_STATUSES.has(nextStatus)) back("invalid");

  const { error: updateError } = await client
    .from("arstar_ideas")
    .update({ status: nextStatus, updated_at: new Date().toISOString() })
    .eq("id", ideaId)
    .eq("workspace_id", workspace.id);

  if (updateError) back("failed");
  revalidatePath("/dashboard/create");
  back("updated");
}
