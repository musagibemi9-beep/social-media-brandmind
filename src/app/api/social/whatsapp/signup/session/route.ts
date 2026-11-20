import {NextResponse} from "next/server";
import {createClient} from "@/lib/supabase/server";
import {createAdminClient} from "@/lib/supabase/admin";
import {requireVerifiedStepUp} from "@/lib/auth/require-step-up";
import {newWhatsAppSignupState,stateDigest,validUuid} from "@/lib/social/whatsapp-embedded-signup";
export const runtime="nodejs";
export async function POST(request:Request){
 const db=await createClient();
 const {data:auth,error}=await db.auth.getClaims(),userId=auth?.claims?.sub;
 if(error||!userId)return NextResponse.json({error:"Sign in first."},{status:401});
 if(!(await requireVerifiedStepUp()))return NextResponse.json({error:"Complete account verification first."},{status:403});
 let raw:unknown;try{
  const body=await request.text();if(body.length>1024)return NextResponse.json({error:"Request too large."},{status:413});
  raw=JSON.parse(body);
 }catch{return NextResponse.json({error:"Invalid request."},{status:400})}
 const brandId=(raw as {brandId?:unknown}|null)?.brandId;
 if(!validUuid(brandId))return NextResponse.json({error:"Select a brand."},{status:400});
 const {data:brand}=await db.from("brands").select("id,workspace_id").eq("id",brandId).maybeSingle();
 if(!brand)return NextResponse.json({error:"Brand access denied."},{status:403});
 const {data:member}=await db.from("workspace_members").select("role").eq("workspace_id",brand.workspace_id).eq("user_id",userId).maybeSingle();
 if(!member||!["owner","admin"].includes(member.role))return NextResponse.json({error:"Only owners and administrators may authorize business accounts."},{status:403});
 const appId=process.env.META_WHATSAPP_APP_ID,configId=process.env.META_WHATSAPP_SIGNUP_CONFIG_ID;
 if(process.env.WHATSAPP_EMBEDDED_SIGNUP_ENABLED!=="true"||!appId||!configId)
  return NextResponse.json({error:"Meta business onboarding is not enabled."},{status:503});
 const state=newWhatsAppSignupState();
 try{
  const {error:saveError}=await createAdminClient().from("brandmind_whatsapp_signup_sessions")
   .insert({state_hash:stateDigest(state),brand_id:brandId,initiated_by:userId,
    expires_at:new Date(Date.now()+600000).toISOString()});
  if(saveError)throw new Error("Could not create session.");
  return NextResponse.json({state,appId,configId,expiresInSeconds:600},{headers:{"Cache-Control":"no-store"}});
 }catch{return NextResponse.json({error:"Secure signup sessions are not available."},{status:503})}
}
