import { createClient } from "@/lib/supabase/server";
import { listMyWorkspacesAndBrands, getActiveWorkspace } from "@/lib/workspaces/workspace-service";
import DashboardShell from "./dashboard-shell";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const email = typeof data?.claims?.email === "string" ? data.claims.email : "Account";

  const workspaces = await listMyWorkspacesAndBrands();
  const activeWorkspace = await getActiveWorkspace(workspaces);
  const brands = activeWorkspace?.brands ?? [];
  const brandIds = brands.map((brand) => brand.id);

  const { data: accounts } = brandIds.length
    ? await supabase
        .from("social_accounts")
        .select("id,brand_id,platform,account_name,username")
        .in("brand_id", brandIds)
        .eq("status", "connected")
        .order("created_at", { ascending: false })
    : { data: [] };

  return (
    <DashboardShell
      workspaceName={activeWorkspace?.name ?? "Workspace"}
      workspaceId={activeWorkspace?.id ?? ""}
      workspaces={workspaces.map((workspace) => ({ id: workspace.id, name: workspace.name }))}
      email={email}
      accounts={(accounts ?? []).map((account) => ({
        id: account.id,
        platform: account.platform,
        account_name: account.account_name,
        username: account.username,
      }))}
    >
      {children}
    </DashboardShell>
  );
}
