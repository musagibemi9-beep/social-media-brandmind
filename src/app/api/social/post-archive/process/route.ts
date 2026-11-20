import {NextResponse} from "next/server";
import {createAdminClient} from "@/lib/supabase/admin";
import {syncAutomaticSocialHistory} from "@/lib/social/social-history-worker";

export const runtime="nodejs";
export const maxDuration=60;

export async function POST(request:Request){
 const authorization=request.headers.get("authorization")||"";
 const candidate=authorization.startsWith("Bearer ")?authorization.slice(7).trim():"";
 if(!candidate)return NextResponse.json({error:"Unauthorized"},{status:401});
 const secret=process.env.CRON_SECRET;
 let authorized=Boolean(secret&&candidate===secret);
 if(!authorized){
  const {data,error}=await createAdminClient().rpc("verify_brandmind_analytics_cron_token",{candidate_token:candidate});
  authorized=!error&&data===true;
 }
 if(!authorized)return NextResponse.json({error:"Unauthorized"},{status:401});
 try{
  const result=await syncAutomaticSocialHistory(3);
  return NextResponse.json({ok:true,...result},{headers:{"Cache-Control":"no-store"}});
 }catch(error){
  console.error("Automatic history worker failed",error instanceof Error?error.message:"Unknown error");
  return NextResponse.json({error:"History sync unavailable"},{status:500});
 }
}
