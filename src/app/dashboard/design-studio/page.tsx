import {createClient} from "@/lib/supabase/server";
import {listMyWorkspacesAndBrands,getActiveWorkspace} from "@/lib/workspaces/workspace-service";
import DesignStudio from "./editor";
import {adobeExpressConfig} from "@/lib/integrations/adobe-express-config";
import {canvaConfig} from "@/lib/integrations/canva-config";
import {drivePickerConfig} from "@/lib/integrations/drive-picker-config";
import {dropboxPickerConfig} from "@/lib/integrations/dropbox-picker-config";
import {oneDrivePickerConfig} from "@/lib/integrations/onedrive-config";
import Link from "next/link";
export default async function DesignStudioPage({searchParams}:{searchParams:Promise<{brandId?:string;goal?:string}>}){
 const params=await searchParams;
 const supabase=await createClient();
 const {data}=await supabase.auth.getClaims();
 const workspaces=await listMyWorkspacesAndBrands();
 const workspace=params.brandId?workspaces.find(w=>w.brands.some(b=>b.id===params.brandId&&b.status!=="archived")):await getActiveWorkspace(workspaces);
 if(params.brandId&&!workspace)return <section className="bm-oh-panel p-5"><h1>Brand unavailable</h1><Link href="/dashboard/brands">Choose brand</Link></section>;
 const brands=(workspace?.brands??[]).filter(b=>b.status!=="archived").map(b=>({id:b.id,name:b.name}));
 return <DesignStudio adobeConfig={adobeExpressConfig(workspace?.id)} canvaAvailable={Boolean(canvaConfig(workspace?.id))} key={[params.brandId,params.goal,workspace?.id].join(":")} initialBrandId={params.brandId} initialGoal={params.goal} driveConfig={drivePickerConfig(workspace?.id)} dropboxConfig={dropboxPickerConfig(workspace?.id)} oneDriveConfig={oneDrivePickerConfig(workspace?.id)} accountScope={String(data?.claims?.sub??"")} workspaceId={workspace?.id??""} brands={brands}/>;
}
