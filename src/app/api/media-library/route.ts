import {NextResponse} from "next/server";
import {createClient} from "@/lib/supabase/server";
import {listMyWorkspacesAndBrands} from "@/lib/workspaces/workspace-service";
import {libraryAssets} from "@/lib/media/library-assets";
export const dynamic="force-dynamic";
const json=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"no-store"}});
export async function GET(request:Request){
 const db=await createClient(),{data:auth,error}=await db.auth.getClaims();
 if(error||!auth?.claims?.sub)return json({error:"Sign in first."},401);
 const brandId=new URL(request.url).searchParams.get("brandId");
 if(!brandId||!/^[a-zA-Z0-9-]{1,80}$/.test(brandId))return json({error:"Choose a brand."},400);
 const workspaces=await listMyWorkspacesAndBrands();
 const brand=workspaces.flatMap(w=>w.brands).find(b=>b.id===brandId&&b.status!=="archived");
 if(!brand)return json({error:"Brand unavailable."},404);
 const storageBase=(process.env.NEXT_PUBLIC_SUPABASE_URL??"").replace(/\/$/,"");
 const [{data,error:readError},{data:registered}]=await Promise.all([
  db.from("content_items").select("media_urls").eq("brand_id",brand.id).order("updated_at",{ascending:false}).limit(60),
  db.from("brand_assets").select("storage_path").eq("brand_id",brand.id).in("asset_type",["image","video"]).not("storage_path","is",null).order("created_at",{ascending:false}).limit(40),
 ]);
 if(readError)return json({error:"Media library unavailable."},503);
 const registeredRows=storageBase?(registered??[]).flatMap(row=>typeof row.storage_path==="string"&&row.storage_path.startsWith(brand.id+"/")?[{media_urls:[`${storageBase}/storage/v1/object/public/brandmind-media/${row.storage_path}`]}]:[]):[];
 return json({assets:libraryAssets([...registeredRows,...(data??[])],brand.id,process.env.NEXT_PUBLIC_SUPABASE_URL??""),scope:"Latest 40 registered assets and 60 content records, up to 40 unique publishing assets"});
}
