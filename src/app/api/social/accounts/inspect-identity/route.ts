import {NextResponse} from "next/server";
import {createClient} from "@/lib/supabase/server";
import {createAdminClient} from "@/lib/supabase/admin";
import {decryptSocialToken} from "@/lib/social/social-token-crypto";
import {inspectProviderAccountIdentity} from "@/lib/social/provider-identity-check";

export const runtime="nodejs";
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function POST(request:Request){
  const supabase=await createClient();
  const {data:claims,error:authError}=await supabase.auth.getClaims();
  const userId=claims?.claims?.sub;
  if(authError||!userId)return NextResponse.json({error:"Authentication required."},{status:401});
  let body:{accountId?:unknown};
  try{body=await request.json();}
  catch{return NextResponse.json({error:"Invalid request."},{status:400});}
  const accountId=typeof body.accountId==="string"?body.accountId.trim():"";
  if(!UUID.test(accountId))return NextResponse.json({error:"Invalid account ID."},{status:400});

  const {data:account}=await supabase.from("social_accounts")
    .select("id,brand_id,platform,account_name,username,provider_account_id")
    .eq("id",accountId).maybeSingle();
  if(!account)return NextResponse.json({error:"Account not found."},{status:404});
  const {data:brand}=await supabase.from("brands")
    .select("id,name,workspace_id").eq("id",account.brand_id).maybeSingle();
  if(!brand)return NextResponse.json({error:"Brand not found."},{status:404});
  const {data:membership}=await supabase.from("workspace_members")
    .select("role").eq("workspace_id",brand.workspace_id).eq("user_id",userId).maybeSingle();
  if(!membership)return NextResponse.json({error:"Workspace access denied."},{status:403});

  const {data:secret}=await createAdminClient().from("social_accounts")
    .select("access_token_encrypted,metadata")
    .eq("id",accountId).eq("brand_id",brand.id).maybeSingle();
  let token:string|null=null;
  if(secret?.access_token_encrypted){
    try{token=await decryptSocialToken(secret.access_token_encrypted);}
    catch{token=null;}
  }
  const meta=secret?.metadata&&typeof secret.metadata==="object"&&!Array.isArray(secret.metadata)
    ?secret.metadata as Record<string,unknown>:{};
  const result=await inspectProviderAccountIdentity({
    platform:account.platform,
    providerAccountId:account.provider_account_id,
    connectionMethod:typeof meta.connectionMethod==="string"?meta.connectionMethod:null,
    accessToken:token,
  },{graphVersion:process.env.META_GRAPH_API_VERSION??"v24.0"});
  return NextResponse.json({
    brandName:brand.name,platform:account.platform,
    storedName:account.account_name??account.username??"",
    ...result,
  },{headers:{"Cache-Control":"no-store"}});
}
