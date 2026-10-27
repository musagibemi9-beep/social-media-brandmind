import IdeasStudio from "@/components/ideas-studio";
import { getActiveWorkspace, listMyWorkspacesAndBrands } from "@/lib/workspaces/workspace-service";

export default async function DashboardIdeasPage() {
  const workspaces = await listMyWorkspacesAndBrands();
  const activeWorkspace = await getActiveWorkspace(workspaces);
  const brands = (activeWorkspace?.brands ?? []).map((brand) => ({
    id: brand.id,
    name: brand.name,
  }));

  return (
    <IdeasStudio
      workspaceName={activeWorkspace?.name ?? null}
      workspaceId={activeWorkspace?.id ?? null}
      brands={brands}
    />
  );
}
