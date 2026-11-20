import {NextResponse} from "next/server";
import {createClient} from "@/lib/supabase/server";
import {createAdminClient} from "@/lib/supabase/admin";
import {requireVerifiedStepUp} from "@/lib/auth/require-step-up";
import {encryptSocialToken} from "@/lib/social/social-token-crypto";
import {stateDigest,validSignupState,validMetaCode,validMetaId} from "@/lib/social/whatsapp-embedded-signup";
import {exchangeWhatsAppSignupCode,verifyWhatsAppBusinessPhone} from "@/lib/social/whatsapp-meta-verify";

export const runtime="nodejs";
/** Finish one Meta Embedded Signup, verified against the same signed-in admin and brand.
 * Do NOT enable outgoing customer messages here.
 */
export async function POST(request:Request){
 const user=await createClient();
 const {data:auth,error:authError}=await user.auth.getClaims();
 const userId=auth?.claims?.sub;
 if(authError||!userId)return NextResponse.json({error:"Sign in to complete business authorization."},{status:401});
 if(!(await requireVerifiedStepUp()))return NextResponse.json({error:"Complete account verification first."},{status:403});
 if(process.env.WHATSAPP_EMBEDDED_SIGNUP_ENABLED!=="true")
  return NextResponse.json({error:"WhatsApp onboarding is not enabled in this deployment."},{status:503});
 let body:unknown;
 try{const raw=await request.text();if(raw.length>5000)return NextResponse.json({error:"Request too large."},{status:413});body=JSON.parse(raw)}
 catch{return NextResponse.json({error:"Invalid authorization response."},{status:400})}
 const obj=body as {state?:unknown;code?:unknown;wabaId?:unknown;phoneNumberId?:unknown}|null;
 if(!obj||!validSignupState(obj.state)||!validMetaCode(obj.code)||!validMetaId(obj.wabaId)||!validMetaId(obj.phoneNumberId))
  return NextResponse.json({error:"Incomplete Meta authorization details."},{status:400});
 const admin=createAdminClient();
 const {data:session,error:lookupError}=await admin.from("brandmind_whatsapp_signup_sessions")
  .select("id,brand_id,initiated_by,status,expires_at").eq("state_hash",stateDigest(obj.state)).eq("initiated_by",userId).maybeSingle();
 if(lookupError||!session||session.status!=="pending"||new Date(session.expires_at).getTime()<=Date.now())
  return NextResponse.json({error:"This authorization session has expired or was used. Start again."},{status:409});
 const {data:brand}=await user.from("brands").select("id,workspace_id").eq("id",session.brand_id).maybeSingle();
 if(!brand)return NextResponse.json({error:"Brand access denied."},{status:403});
 const {data:membership}=await user.from("workspace_members").select("role").eq("workspace_id",brand.workspace_id).eq("user_id",userId).maybeSingle();
 if(!membership||!["owner","admin"].includes(membership.role))
  return NextResponse.json({error:"Only an authorized administrator can connect this business."},{status:403});
 // Atomic compare-and-swap prevents two requests using the same state.
 const {data:claimed,error:claimError}=await admin.from("brandmind_whatsapp_signup_sessions")
  .update({status:"consuming",consumed_at:new Date().toISOString()})
  .eq("id",session.id).eq("status","pending").gt("expires_at",new Date().toISOString())
  .select("id").maybeSingle();
 if(claimError||!claimed)return NextResponse.json({error:"Authorization was already used."},{status:409});
 try{
  const token=await exchangeWhatsAppSignupCode(obj.code);
  const phone=await verifyWhatsAppBusinessPhone(token,obj.wabaId,obj.phoneNumberId);
  // A phone ID is globally unique. Never transfer it between businesses or brands
  // as a side effect of OAuth; disconnection + explicit reprovisioning is required.
  const {data:existing,error:existingError}=await admin.from("brandmind_whatsapp_connections")
   .select("id,brand_id,waba_id,phone_number_id,status").eq("phone_number_id",obj.phoneNumberId).maybeSingle();
  if(existingError)throw new Error("Business ownership could not be checked.");
  if(existing&&(existing.brand_id!==session.brand_id||existing.waba_id!==obj.wabaId||existing.status==="revoked"))
   throw new Error("This WhatsApp number is already assigned or was revoked. Contact the workspace administrator.");
  let connectionId=existing?.id as string|undefined;
  if(!connectionId){
   const {data:newConnection,error:createError}=await admin.from("brandmind_whatsapp_connections")
    .insert({brand_id:session.brand_id,waba_id:obj.wabaId,phone_number_id:obj.phoneNumberId,
      display_phone_number:phone.displayPhone,status:"pending",onboarded_by:userId})
    .select("id").single();
   if(createError||!newConnection)throw new Error("Unable to reserve this authorized business phone.");
   connectionId=newConnection.id;
  }
  const encrypted=await encryptSocialToken(token);
  const {error:secretError}=await admin.from("brandmind_whatsapp_connection_secrets")
   .upsert({connection_id:connectionId,access_token_encrypted:encrypted,updated_at:new Date().toISOString()},{onConflict:"connection_id"});
  if(secretError)throw new Error("Unable to protect business authorization.");
  const {error:activateError}=await admin.from("brandmind_whatsapp_connections")
   .update({status:"connected",verified_at:new Date().toISOString(),display_phone_number:phone.displayPhone})
   .eq("id",connectionId).eq("brand_id",session.brand_id).eq("phone_number_id",obj.phoneNumberId);
  if(activateError)throw new Error("Business connection could not be activated.");
  await admin.from("brandmind_whatsapp_signup_sessions").update({status:"completed",completed_at:new Date().toISOString()}).eq("id",session.id);
  return NextResponse.json({connected:true,brandId:session.brand_id,phoneNumberId:obj.phoneNumberId,
   messagesEnabled:false,note:"Business verified. Messaging remains disabled until WhatsApp webhook and inbox testing pass."},{headers:{"Cache-Control":"no-store"}});
 }catch(error){
  await admin.from("brandmind_whatsapp_signup_sessions").update({status:"failed"}).eq("id",session.id);
  return NextResponse.json({error:error instanceof Error?error.message:"WhatsApp business authorization failed."},{status:422});
 }
}
