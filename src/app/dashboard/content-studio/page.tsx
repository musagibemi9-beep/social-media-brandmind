import { listMyWorkspacesAndBrands } from "@/lib/workspaces/workspace-service";
import ContentStudio from "./studio";

export default async function ContentStudioPage() {
  const workspaces = await listMyWorkspacesAndBrands();
  const brands = workspaces.flatMap((workspace) => workspace.brands.map((brand) => ({
    id: brand.id,
    name: brand.name,
    websiteUrl: brand.website_url,
  })));
  return <ContentStudio brands={brands} />;
}
