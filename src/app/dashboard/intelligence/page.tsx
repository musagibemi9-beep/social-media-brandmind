import { listMyWorkspacesAndBrands, getActiveWorkspace } from "@/lib/workspaces/workspace-service";
import IntelligenceWorkbench from "./intelligence-workbench";

export default async function IntelligencePage() {
  const workspaces = await listMyWorkspacesAndBrands();
  const activeWorkspace = await getActiveWorkspace(workspaces);
  const brands = (activeWorkspace?.brands ?? []).map((brand) => ({ id: brand.id, name: brand.name }));

  return <IntelligenceWorkbench brands={brands} workspaceName={activeWorkspace?.name ?? "Workspace"} />;
}
