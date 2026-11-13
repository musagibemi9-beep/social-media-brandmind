import { redirect } from "next/navigation";
import IdeasStudio from "@/components/ideas-studio";
import { createClient } from "@/lib/supabase/server";
import { getActiveWorkspace, listMyWorkspacesAndBrands } from "@/lib/workspaces/workspace-service";

export default async function PlanStudioPage() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims?.sub) redirect("/login?next=%2Fideation-studio");
  const {data:aal}=await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if(aal?.nextLevel==="aal2"&&aal.currentLevel!=="aal2")redirect("/auth/verify?next=%2Fideation-studio");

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
