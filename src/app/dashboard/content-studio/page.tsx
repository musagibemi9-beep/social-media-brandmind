import { createClient } from "@/lib/supabase/server";
import { listMyWorkspacesAndBrands, getActiveWorkspace } from "@/lib/workspaces/workspace-service";
import ContentStudio from "./studio";
import {drivePickerConfig} from "@/lib/integrations/drive-picker-config";
import {dropboxPickerConfig} from "@/lib/integrations/dropbox-picker-config";
import {oneDrivePickerConfig} from "@/lib/integrations/onedrive-config";
import Link from "next/link";

export default async function ContentStudioPage({searchParams}:{searchParams:Promise<{brandId?:string;contentId?:string;duplicateFrom?:string}>}) {
  const params=await searchParams;
  const supabase = await createClient();
  const workspaces = await listMyWorkspacesAndBrands();
  const activeWorkspace = params.brandId ? workspaces.find(workspace=>workspace.brands.some(brand=>brand.id===params.brandId&&brand.status!=="archived")) : await getActiveWorkspace(workspaces);
  if(params.brandId&&!activeWorkspace) return <section className="bm-oh-panel p-5"><h1>Brand unavailable</h1><p>Select an available brand before creating content.</p><Link href="/dashboard/brands">Choose brand</Link></section>;
  const brands = (activeWorkspace?.brands ?? []).filter(brand=>brand.status!=="archived").map((brand) => ({ id: brand.id, name: brand.name, websiteUrl: brand.website_url }));
  const brandIds = brands.map((brand) => brand.id);
  const { data: accounts } = brandIds.length
    ? await supabase.from("social_accounts").select("id,brand_id,platform,account_name,username,status,provider_account_id,metadata").in("brand_id", brandIds).eq("status", "connected").order("created_at", { ascending: false })
    : { data: [] };
  return <ContentStudio key={[params.brandId,params.contentId,params.duplicateFrom,activeWorkspace?.id].join(":")} initialBrandId={params.brandId} driveConfig={drivePickerConfig(activeWorkspace?.id)} dropboxConfig={dropboxPickerConfig(activeWorkspace?.id)} oneDriveConfig={oneDrivePickerConfig(activeWorkspace?.id)} brands={brands} accounts={(accounts??[]).filter(account=>!(account.metadata&&typeof account.metadata==="object"&&!Array.isArray(account.metadata)&&(account.metadata as Record<string,unknown>).brandmindArchived===true))} youtubePublishingEnabled={process.env.YOUTUBE_PUBLISHING_ENABLED === "true"} />;
}
