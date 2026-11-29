import {NextRequest,NextResponse} from "next/server";
import {createHash,randomBytes} from "node:crypto";
import {createClient} from "@/lib/supabase/server";
import {createAdminClient} from "@/lib/supabase/admin";
import {oneDrivePickerConfig} from "@/lib/integrations/onedrive-config";
import {encryptSocialToken,decryptSocialToken} from "@/lib/social/social-token-crypto";
import {CANONICAL_INTEGRATION_ORIGIN,isApprovedIntegrationOrigin,resolveIntegrationOrigin} from "@/lib/integrations/approved-origin";

export const runtime="nodejs";
export const dynamic="force-dynamic";
const CALLBACK=CANONICAL_INTEGRATION_ORIGIN+"/api/integrations/onedrive";
const SCOPE="https://graph.microsoft.com/Files.Read";
const COOKIE="arstar_onedrive_oauth_state";
const TABLE="arstar_onedrive_connections";
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const noStore={"Cache-Control":"no-store","Pragma":"no-cache","Referrer-Policy":"no-referrer"};
const json=(body:object,status=200)=>NextResponse.json(body,{status,headers:noStore});
const cookieOptions={httpOnly:true,secure:true,sameSite:"lax" as const,path:"/api/integrations/onedrive"};
type OAuthState={kind:"onedrive-oauth-v1";nonce:string;verifier:string;userId:string;workspaceId:string;brandId:string;expiresAt:number};
type RefreshRecord={kind:"onedrive-refresh-v1";userId:string;workspaceId:string;clientId:string;refreshToken:string};
type TokenResult={access_token?:string;refresh_token?:string;expires_in?:number;scope?:string;error?:string;token_type?:string};

function statusPage(status:string,brandId?:string,clear=false,redirectOrigin=CANONICAL_INTEGRATION_ORIGIN){
 const url=new URL("/dashboard/integrations",redirectOrigin);
 if(brandId&&UUID.test(brandId))url.searchParams.set("brandId",brandId);
 url.searchParams.set("oneDriveStatus",status);
 const response=NextResponse.redirect(url,303);
 for(const [key,value] of Object.entries(noStore))response.headers.set(key,value);
 if(clear)response.cookies.set(COOKIE,"",{...cookieOptions,maxAge:0});
 return response;
}
async function context(brandId:string){
 if(!UUID.test(brandId))return null;
 const supabase=await createClient();
 const {data:{user},error}=await supabase.auth.getUser();
 if(error||!user)return null;
 const {data:aal,error:aalError}=await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
 if(aalError||!aal||(aal.nextLevel==="aal2"&&aal.currentLevel!=="aal2"))return null;
 const {data:brand,error:brandError}=await supabase.from("brands").select("id,workspace_id,status").eq("id",brandId).maybeSingle();
 if(brandError||!brand||brand.status==="archived")return null;
 const config=oneDrivePickerConfig(brand.workspace_id);
 if(!config)return null;
 return {userId:user.id,workspaceId:brand.workspace_id,brandId,clientId:config.clientId};
}
function onlyOneDrive(scope:unknown){if(typeof scope!=="string")return false;const values=scope.trim().toLowerCase().split(/\s+/).map(s=>s.replace(/^https:\/\/graph\.microsoft\.com\//,""));return values.includes("files.read")&&values.every(s=>["files.read","offline_access","openid","profile","email"].includes(s));}
function secret(){const s=process.env.ARSTAR_ONEDRIVE_CLIENT_SECRET?.trim();return s||null;}
async function exchange(params:Record<string,string>){
 const response=await fetch("https://login.microsoftonline.com/common/oauth2/v2.0/token",{method:"POST",body:new URLSearchParams(params),headers:{"Content-Type":"application/x-www-form-urlencoded"},cache:"no-store",redirect:"error",signal:AbortSignal.timeout(20000)});
 const body=await response.json() as TokenResult;
 return {ok:response.ok,body};
}
async function sealed(ctx:{userId:string;workspaceId:string;clientId:string},refreshToken:string){
 const record:RefreshRecord={kind:"onedrive-refresh-v1",userId:ctx.userId,workspaceId:ctx.workspaceId,clientId:ctx.clientId,refreshToken};
 return encryptSocialToken(JSON.stringify(record));
}
function owned(ctx:{userId:string;workspaceId:string}){
 return createAdminClient().from(TABLE).select("encrypted_refresh_token").eq("user_id",ctx.userId).eq("workspace_id",ctx.workspaceId).maybeSingle();
}
function clearRow(ctx:{userId:string;workspaceId:string},cipher?:string){
 const query=createAdminClient().from(TABLE).delete().eq("user_id",ctx.userId).eq("workspace_id",ctx.workspaceId);
 return cipher?query.eq("encrypted_refresh_token",cipher):query;
}

export async function GET(request:NextRequest){
 const params=request.nextUrl.searchParams;
 const redirectOrigin=resolveIntegrationOrigin(request);
 try{
  if(params.get("action")==="connect"){
   if(request.headers.get("sec-fetch-site")==="cross-site")return statusPage("not_authorized",undefined,false,redirectOrigin);
   const brandId=params.get("brandId")??"";
   const ctx=await context(brandId);
   if(!ctx)return statusPage("not_authorized",undefined,false,redirectOrigin);
   if(!secret())return statusPage("setup_required",brandId,false,redirectOrigin);
   const state:OAuthState={kind:"onedrive-oauth-v1",nonce:randomBytes(32).toString("base64url"),verifier:randomBytes(48).toString("base64url"),userId:ctx.userId,workspaceId:ctx.workspaceId,brandId,expiresAt:Date.now()+10*60*1000};
   const url=new URL("https://login.microsoftonline.com/common/oauth2/v2.0/authorize");
   url.search=new URLSearchParams({client_id:ctx.clientId,redirect_uri:CALLBACK,response_type:"code",scope:SCOPE+" offline_access",response_mode:"query",prompt:"select_account",state:state.nonce,code_challenge:createHash("sha256").update(state.verifier).digest("base64url"),code_challenge_method:"S256"}).toString();
   const response=NextResponse.redirect(url,303);
   for(const [key,value] of Object.entries(noStore))response.headers.set(key,value);
   response.cookies.set(COOKIE,await encryptSocialToken(JSON.stringify(state)),{...cookieOptions,maxAge:600});
   return response;
  }
  const raw=request.cookies.get(COOKIE)?.value;
  if(!raw)return statusPage("authorization_expired",undefined,true,redirectOrigin);
  let state:OAuthState;
  try{state=JSON.parse(await decryptSocialToken(raw));}catch{return statusPage("authorization_expired",undefined,true,redirectOrigin);}
  if(state.kind!=="onedrive-oauth-v1"||state.expiresAt<Date.now()||state.nonce!==params.get("state"))return statusPage("authorization_expired",undefined,true,redirectOrigin);
  const ctx=await context(state.brandId);
  if(!ctx||ctx.userId!==state.userId||ctx.workspaceId!==state.workspaceId)return statusPage("not_authorized",undefined,true,redirectOrigin);
  if(params.get("error")||!params.get("code"))return statusPage("cancelled",ctx.brandId,true,redirectOrigin);
  const clientSecret=secret();
  if(!clientSecret)return statusPage("setup_required",ctx.brandId,true,redirectOrigin);
  const {ok,body}=await exchange({client_id:ctx.clientId,client_secret:clientSecret,code:params.get("code")!,redirect_uri:CALLBACK,code_verifier:state.verifier,grant_type:"authorization_code",scope:SCOPE+" offline_access"});
  if(!ok||!body.access_token)return statusPage("authorization_failed",ctx.brandId,true,redirectOrigin);
  if(!onlyOneDrive(body.scope))return statusPage("scope_mismatch",ctx.brandId,true,redirectOrigin);
  if(!body.refresh_token)return statusPage("no_refresh_token",ctx.brandId,true,redirectOrigin);
  const {error}=await createAdminClient().from(TABLE).upsert({user_id:ctx.userId,workspace_id:ctx.workspaceId,encrypted_refresh_token:await sealed(ctx,body.refresh_token),connected_at:new Date().toISOString()},{onConflict:"user_id,workspace_id"});
  return statusPage(error?"storage_failed":"connected",ctx.brandId,true,redirectOrigin);
 }catch{return statusPage("authorization_failed",undefined,true,redirectOrigin);}
}
export async function POST(request:NextRequest){
 if(!isApprovedIntegrationOrigin(request.headers.get("origin")))return json({error:"Invalid request origin."},403);
 try{
  const input=await request.json();
  const ctx=await context(typeof input?.brandId==="string"?input.brandId:"");
  if(!ctx)return json({error:"OneDrive is not available for this brand."},403);
  if(input.action==="disconnect"){
   const {error}=await clearRow(ctx);
   return error?json({error:"Could not disconnect OneDrive."},503):json({connected:false});
  }
  if(!secret())return json({connected:false,configured:false});
  if(input.action!=="status"&&input.action!=="token")return json({error:"Invalid action."},400);
  const {data:row,error}=await owned(ctx);
  if(error)return json({error:"OneDrive connection status could not be loaded."},503);
  if(!row)return json({connected:false,configured:true});
  if(input.action==="status")return json({connected:true,configured:true});
  const record=JSON.parse(await decryptSocialToken(row.encrypted_refresh_token)) as RefreshRecord;
  if(record.kind!=="onedrive-refresh-v1"||record.userId!==ctx.userId||record.workspaceId!==ctx.workspaceId||record.clientId!==ctx.clientId||!record.refreshToken)return json({error:"OneDrive connection needs to be replaced."},409);
  const {ok,body}=await exchange({client_id:ctx.clientId,client_secret:secret()!,refresh_token:record.refreshToken,grant_type:"refresh_token",scope:SCOPE+" offline_access"});
  if(!ok){
   if(body.error==="invalid_grant"){
    const {error:removeError}=await clearRow(ctx,row.encrypted_refresh_token);
    if(removeError)return json({error:"OneDrive connection expired. Please reconnect."},409);
    return json({connected:false,configured:true,expired:true});
   }
   return json({error:"Microsoft could not renew the OneDrive session. Try again."},503);
  }
  if(!body.access_token||!Number.isFinite(Number(body.expires_in))||Number(body.expires_in)<=30||(body.scope!==undefined&&!onlyOneDrive(body.scope)))return json({error:"Microsoft returned an invalid or broader OneDrive authorization. Reconnect."},409);
  // Guard against a disconnect/replacement during the refresh request.
  const admin=createAdminClient();
  const filter=admin.from(TABLE).update({encrypted_refresh_token:body.refresh_token?await sealed(ctx,body.refresh_token):row.encrypted_refresh_token}).eq("user_id",ctx.userId).eq("workspace_id",ctx.workspaceId).eq("encrypted_refresh_token",row.encrypted_refresh_token);
  const {data:matched,error:saveError}=await filter.select("user_id").maybeSingle();
  if(saveError)return json({error:"OneDrive connection could not be renewed safely."},503);
  if(!matched)return json({connected:false,configured:true});
  return json({connected:true,configured:true,accessToken:body.access_token,expiresIn:Math.min(Number(body.expires_in),3600)});
 }catch{return json({error:"OneDrive connection could not be completed."},503);}
}
