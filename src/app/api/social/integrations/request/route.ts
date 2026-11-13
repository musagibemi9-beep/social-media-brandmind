import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isRequestableSocialConnector } from "@/lib/social/platforms-catalog";

const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export async function POST(request:Request){
 const supabase=await createClient();
 const {data:claims,error:authError}=await supabase.auth.getClaims();
 const userId=claims?.claims?.sub;
 if(authError||!userId)return NextResponse.json({error:"Sign in to request an integration."},{status:401});
 let body:{brandId?:unknown;platform?:unknown};
 try{
  const raw=await request.text();
  if(raw.length>1500)return NextResponse.json({error:"Request too large."},{status:413});
  body=JSON.parse(raw);
 }catch{return NextResponse.json({error:"Invalid request."},{status:400});}
 const brandId=body.brandId,platform=body.platform;
 if(typeof brandId!=="string"||!UUID.test(brandId)||!isRequestableSocialConnector(platform))
  return NextResponse.json({error:"Choose a valid brand and requested platform."},{status:400});
 const {data:brand}=await supabase.from("brands").select("id,workspace_id").eq("id",brandId).maybeSingle();
 if(!brand)return NextResponse.json({error:"Brand access denied."},{status:403});
 const {data:member}=await supabase.from("workspace_members").select("role")
  .eq("workspace_id",brand.workspace_id).eq("user_id",userId).maybeSingle();
 if(!member)return NextResponse.json({error:"Brand access denied."},{status:403});
 const {error}=await supabase.from("brandmind_integration_requests")
  .upsert({brand_id:brandId,user_id:userId,platform},{onConflict:"brand_id,user_id,platform",ignoreDuplicates:true});
 if(error)return NextResponse.json({error:"Could not record the request. Please try again."},{status:503});
 return NextResponse.json({ok:true,message:"Request recorded. This platform is not yet connected or enabled for publishing."},{status:202});
}
