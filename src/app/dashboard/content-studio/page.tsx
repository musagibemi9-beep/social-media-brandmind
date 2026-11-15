import { createClient } from "@/lib/supabase/server";
import { listMyWorkspacesAndBrands, getActiveWorkspace } from "@/lib/workspaces/workspace-service";
import ContentStudio from "./studio";

export default async function ContentStudioPage() {
  const supabase = await createClient();
  const workspaces = await listMyWorkspacesAndBrands();
  const activeWorkspace = await getActiveWorkspace(workspaces);
  const brands = (activeWorkspace?.brands ?? []).map((brand) => ({ id: brand.id, name: brand.name, websiteUrl: brand.website_url }));
  const brandIds = brands.map((brand) => brand.id);
  const { data: accounts } = brandIds.length
    ? await supabase.from("social_accounts").select("id,brand_id,platform,account_name,username,status,provider_account_id").in("brand_id", brandIds).eq("status", "connected").order("created_at", { ascending: false })
    : { data: [] };
  return <ContentStudio brands={brands} accounts={accounts ?? []} youtubePublishingEnabled={process.env.YOUTUBE_PUBLISHING_ENABLED === "true"} />;
}
