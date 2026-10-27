import { redirect } from "next/navigation";
import IdeasStudio from "@/components/ideas-studio";
import { createClient } from "@/lib/supabase/server";
import { getActiveWorkspace, listMyWorkspacesAndBrands } from "@/lib/workspaces/workspace-service";

export default async function PlanStudioPage() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims?.sub) redirect("/login?next=%2Fplan-studio");

  const workspaces = await listMyWorkspacesAndBrands();
  const activeWorkspace = await getActiveWorkspace(workspaces);
  const brands = (activeWorkspace?.brands ?? []).map((brand) => ({
    id: brand.id,
    name: brand.name,
  }));

  return (
    <IdeasStudio
      standalone
      workspaceName={activeWorkspace?.name ?? null}
      workspaceId={activeWorkspace?.id ?? null}
      brands={brands}
    />
  );
}
