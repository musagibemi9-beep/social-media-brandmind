import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { decryptSocialToken } from "@/lib/social/social-token-crypto";
import { verifyProviderReceipt } from "@/lib/publishing/provider-receipt-verification";

export const runtime = "nodejs";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

// Read-only provider requests; appends a visibility observation without touching
// published status, provider receipts, social account credentials or post history.
export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: claims, error: authError } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (authError || !userId) return NextResponse.json({error:"Authentication required."},{status:401});

  let body:{targetId?:unknown};
  try {body=await request.json();}
  catch{return NextResponse.json({error:"Invalid request."},{status:400});}
  const targetId=typeof body.targetId==="string"?body.targetId.trim():"";
  if(!UUID.test(targetId))return NextResponse.json({error:"Invalid destination ID."},{status:400});

  const {data:target,error:targetError}=await supabase.from("content_targets")
    .select("id,content_id,social_account_id,status,provider_post_id").eq("id",targetId).maybeSingle();
  if(targetError||!target)return NextResponse.json({error:"Destination not found."},{status:404});
  if(target.status!=="published"||!target.provider_post_id){
    return NextResponse.json({error:"Only completed provider receipts can be checked."},{status:409});
  }

  const {data:content}=await supabase.from("content_items")
    .select("id,brand_id").eq("id",target.content_id).maybeSingle();
  if(!content)return NextResponse.json({error:"Content not found."},{status:404});
  const {data:brand}=await supabase.from("brands")
    .select("workspace_id").eq("id",content.brand_id).maybeSingle();
  if(!brand)return NextResponse.json({error:"Brand not found."},{status:404});
  const {data:membership}=await supabase.from("workspace_members")
    .select("role").eq("workspace_id",brand.workspace_id).eq("user_id",userId).maybeSingle();
  if(!membership)return NextResponse.json({error:"Workspace access denied."},{status:403});

  const admin=createAdminClient();
  const {data:account,error:accountError}=await admin.from("social_accounts")
    .select("id,brand_id,platform,provider_account_id,access_token_encrypted,metadata,scopes")
    .eq("id",target.social_account_id).eq("brand_id",content.brand_id).maybeSingle();
  if(accountError||!account)return NextResponse.json({error:"Destination is not linked to this content's brand."},{status:409});

  // Cache recent checks to avoid arbitrary repeated read requests to a provider.
  const {data:recent}=await admin.from("publishing_visibility_checks")
    .select("state,provider_permalink,provider_identity,message,response_status,checked_at")
    .eq("content_target_id",target.id)
    .gte("checked_at",new Date(Date.now()-60_000).toISOString())
    .order("checked_at",{ascending:false}).limit(1).maybeSingle();
  if(recent)return NextResponse.json({
    targetId,checkedAt:recent.checked_at,state:recent.state,
    providerPermalink:recent.provider_permalink,
    providerIdentity:recent.provider_identity,
    message:recent.message,responseStatus:recent.response_status,
    cached:true,
  },{headers:{"Cache-Control":"no-store"}});

  let token:string|null=null;
  if(account.access_token_encrypted){
    try {token=await decryptSocialToken(account.access_token_encrypted);}
    catch {token=null;}
  }
  const metadata=account.metadata && typeof account.metadata==="object"&&!Array.isArray(account.metadata)
    ?account.metadata as Record<string,unknown>:{};
  const scopes=Array.isArray(account.scopes)
    ?account.scopes.filter((value):value is string=>typeof value==="string"):[];
  const verification=await verifyProviderReceipt(target.provider_post_id,{
    platform:account.platform,
    providerAccountId:account.provider_account_id,
    connectionMethod:typeof metadata.connectionMethod==="string"?metadata.connectionMethod:null,
    accessToken:token,scopes,
  },{graphVersion:process.env.META_GRAPH_API_VERSION??"v24.0",
     linkedinVersion:process.env.LINKEDIN_API_VERSION??"202608"});
  const now=new Date().toISOString();
  const {error:writeError}=await admin.from("publishing_visibility_checks").insert({
    content_target_id:target.id,brand_id:content.brand_id,checked_by:userId,
    state:verification.state,provider_permalink:verification.providerPermalink,
    provider_identity:verification.providerIdentity,message:verification.message,
    response_status:verification.responseStatus,checked_at:now,
  });
  if(writeError)return NextResponse.json({
    error:"Provider was checked, but its verification result could not be recorded. No post or account was changed.",
  },{status:500});
  return NextResponse.json({
    targetId,checkedAt:now,
    state:verification.state,
    providerPermalink:verification.providerPermalink,
    providerIdentity:verification.providerIdentity,
    message:verification.message,responseStatus:verification.responseStatus,
    cached:false,
  },{headers:{"Cache-Control":"no-store"}});
}
