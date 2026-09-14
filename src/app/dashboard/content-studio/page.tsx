import { createClient } from "@/lib/supabase/server";
import { listMyWorkspacesAndBrands } from "@/lib/workspaces/workspace-service";
import ContentStudio from "./studio";

export default async function ContentStudioPage() {
  const supabase = await createClient();
  const workspaces = await listMyWorkspacesAndBrands();
  const brands = workspaces.flatMap((workspace) => workspace.brands.map((brand) => ({ id: brand.id, name: brand.name, websiteUrl: brand.website_url })));
  const brandIds = brands.map((brand) => brand.id);
  const { data: accounts } = brandIds.length
    ? await supabase.from("social_accounts").select("id,brand_id,platform,account_name,username,status").in("brand_id", brandIds).eq("status", "connected").order("created_at", { ascending: false })
    : { data: [] };
  return <ContentStudio brands={brands} accounts={accounts ?? []} />;
}
