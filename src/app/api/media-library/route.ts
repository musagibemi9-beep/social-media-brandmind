import {NextResponse} from "next/server";
import {createClient} from "@/lib/supabase/server";
import {getActiveWorkspace,listMyWorkspacesAndBrands} from "@/lib/workspaces/workspace-service";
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
 const {data,error:readError}=await db.from("content_items").select("media_urls").eq("brand_id",brand.id).order("updated_at",{ascending:false}).limit(60);
 if(readError)return json({error:"Media library unavailable."},503);
 return json({assets:libraryAssets(data??[],brand.id,process.env.NEXT_PUBLIC_SUPABASE_URL??""),scope:"Latest 60 content records, up to 40 unique publishing assets"});
}
