import { createClient } from "@/lib/supabase/server";
import { listMyWorkspacesAndBrands, getActiveWorkspace } from "@/lib/workspaces/workspace-service";
import DashboardShell from "./dashboard-shell";
import "./phase-four.css";
import {redirect} from "next/navigation";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if(!data?.claims?.sub)redirect("/login?next=%2Fdashboard");
  const {data:aal}=await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if(aal?.nextLevel==="aal2"&&aal.currentLevel!=="aal2")
    redirect("/auth/verify?next=%2Fdashboard");
  const email = typeof data?.claims?.email === "string" ? data.claims.email : "Account";

  const workspaces = await listMyWorkspacesAndBrands();
  const activeWorkspace = await getActiveWorkspace(workspaces);
  const activeWorkspaces = workspaces.map((workspace) => {
    const activeBrands = workspace.brands.filter((brand) => brand.status !== "archived");
    return {
      id: workspace.id,
      name: workspace.name,
      brandIds: activeBrands.map((brand) => brand.id),
      brands: activeBrands.map((brand) => ({ id: brand.id, name: brand.name })),
    };
  });
  // Only active brands the authenticated user can access, with UI filtered by active brand.
  const brandIds = activeWorkspaces.flatMap((workspace) => workspace.brandIds);

  const { data: accounts } = brandIds.length
    ? await supabase
        .from("social_accounts")
        .select("id,brand_id,platform,account_name,username,metadata")
        .in("brand_id", brandIds)
        .eq("status", "connected")
        .order("created_at", { ascending: false })
    : { data: [] };

  return (
    <DashboardShell
      workspaceName={activeWorkspace?.name ?? "Workspace"}
      workspaceId={activeWorkspace?.id ?? ""}
      workspaces={activeWorkspaces}
      email={email}
      preferenceRole={data.claims.user_metadata?.arstar_profile_role}
      preferenceGoals={data.claims.user_metadata?.arstar_profile_goals}
      accounts={(accounts ?? []).filter(account=>!(account.metadata&&typeof account.metadata==="object"&&!Array.isArray(account.metadata)&&(account.metadata as Record<string,unknown>).brandmindArchived===true)).map((account) => ({
        id: account.id,
        brand_id: account.brand_id,
        platform: account.platform,
        account_name: account.account_name,
        username: account.username,
      }))}
    >
      {children}
    </DashboardShell>
  );
}
