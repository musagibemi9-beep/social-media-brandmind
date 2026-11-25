import {NextResponse} from "next/server";
import {randomBytes,createHash} from "node:crypto";
import {createAdminClient} from "@/lib/supabase/admin";
import {crmBrandScope} from "@/lib/crm/brand-scope";
import {boundedJson} from "@/lib/crm/bounded-json";
export const runtime="nodejs";
const reply=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{"Cache-Control":"private, no-store","Referrer-Policy":"no-referrer"}});
export async function POST(request:Request){
 try{
 if(request.headers.get("origin")!==new URL(request.url).origin)return reply({error:"Request denied."},403);
 const p=await boundedJson(request,2048) as {brandId?:unknown;action?:unknown}|null;
 if(!p||(p.action!=="rotate"&&p.action!=="revoke"))return reply({error:"Invalid request."},400);
 const scope=await crmBrandScope(p.brandId,true);
 if(!scope)return reply({error:"Administrator access required."},403);
 const admin=createAdminClient();
 if(p.action==="revoke"){
 const {error}=await admin.from("brandmind_crm_website_keys").update({revoked_at:new Date().toISOString()}).eq("brand_id",scope.brand.id);
 return error?reply({error:"Unable to revoke."},503):reply({active:false});
 }
 const key="arw_"+randomBytes(32).toString("base64url");
 const {error}=await admin.from("brandmind_crm_website_keys").upsert({brand_id:scope.brand.id,key_hash:createHash("sha256").update(key).digest("hex"),created_by:scope.userId,created_at:new Date().toISOString(),revoked_at:null},{onConflict:"brand_id"});
 return error?reply({error:"Unable to create key."},503):reply({active:true,key});
 }catch{return reply({error:"Website settings unavailable."},503)}
}
