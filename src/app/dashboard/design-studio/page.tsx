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
 const brandIds=brands.map(b=>b.id);
 type RawKit={brand_id:string;primary_color?:string|null;secondary_color?:string|null;accent_color?:string|null;background_color?:string|null;text_color?:string|null;heading_font?:string|null;body_font?:string|null};
 let brandKits:Array<{brandId:string;primaryColor:string;secondaryColor:string;accentColor:string;backgroundColor:string;textColor:string;headingFont:string;bodyFont:string}>=[];
 if(brandIds.length){
  const {data:identities}=await supabase.from("brand_identity").select("brand_id,primary_color,secondary_color,accent_color,background_color,text_color,heading_font,body_font").in("brand_id",brandIds);
  const hex=(v:string|null|undefined,fb:string)=>v&&/^#[0-9a-f]{6}$/i.test(v)?v:fb;
  brandKits=((identities??[]) as RawKit[]).map(row=>({
   brandId:row.brand_id,
   primaryColor:hex(row.primary_color,"#6500D4"),
   secondaryColor:hex(row.secondary_color,"#315ee9"),
   accentColor:hex(row.accent_color,"#56c9ef"),
   backgroundColor:hex(row.background_color,"#ffffff"),
   textColor:hex(row.text_color,"#142642"),
   headingFont:String(row.heading_font??"Arial"),
   bodyFont:String(row.body_font??"Arial"),
  }));
 }
 return <DesignStudio adobeConfig={adobeExpressConfig(workspace?.id)} canvaAvailable={Boolean(canvaConfig(workspace?.id))} key={[params.brandId,params.goal,workspace?.id].join(":")} initialBrandId={params.brandId} initialGoal={params.goal} driveConfig={drivePickerConfig(workspace?.id)} dropboxConfig={dropboxPickerConfig(workspace?.id)} oneDriveConfig={oneDrivePickerConfig(workspace?.id)} accountScope={String(data?.claims?.sub??"")} workspaceId={workspace?.id??""} brands={brands} brandKits={brandKits}/>;
}
