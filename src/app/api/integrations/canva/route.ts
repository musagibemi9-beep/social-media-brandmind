import {NextRequest,NextResponse} from "next/server";
import {createHash,randomBytes} from "node:crypto";
import {createClient} from "@/lib/supabase/server";
import {createAdminClient} from "@/lib/supabase/admin";
import {encryptSocialToken,decryptSocialToken} from "@/lib/social/social-token-crypto";
import {canvaConfig} from "@/lib/integrations/canva-config";
import {sniffMediaSignature} from "@/lib/media/media-readiness";
import {readImageDimensions} from "@/lib/media/image-dimensions";
import {CANONICAL_INTEGRATION_ORIGIN,isApprovedIntegrationOrigin,resolveIntegrationOrigin} from "@/lib/integrations/approved-origin";

export const runtime="nodejs";
export const dynamic="force-dynamic";
export const maxDuration=60;
const CALLBACK=CANONICAL_INTEGRATION_ORIGIN+"/api/integrations/canva";
const API="https://api.canva.com/rest/v1",TABLE="arstar_canva_connections",COOKIE="arstar_canva_oauth";
const SCOPES=["design:meta:read","design:content:read","profile:read"];
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ID=/^[A-Za-z0-9_-]{1,180}$/;
const LIMIT=25_000_000,BUCKET="arstar-media-staging";
const HEADERS={"Cache-Control":"no-store","Referrer-Policy":"no-referrer"};
const cookieOpts={httpOnly:true,secure:true,sameSite:"lax" as const,path:"/api/integrations/canva"};
const json=(body:object,status=200)=>NextResponse.json(body,{status,headers:HEADERS});
type Context={userId:string;workspaceId:string;brandId:string;clientId:string};
type State=Context&{kind:"canva-oauth";nonce:string;verifier:string;expires:number};
type RecordData=Context&{kind:"canva-tokens";access:string;refresh:string;expires:number};
type Ticket=Context&{kind:"canva-export";jobId:string;name:string;expires:number};
type Tokens={access_token?:string;refresh_token?:string;expires_in?:number;scope?:string;code?:string;error?:string};
class ApiError extends Error{constructor(message:string,readonly status=400){super(message);}}
const same=(a:Context,b:Context)=>a.userId===b.userId&&a.workspaceId===b.workspaceId&&a.clientId===b.clientId;
function resultPage(status:string,brandId?:string,redirectOrigin=CANONICAL_INTEGRATION_ORIGIN){
 const url=new URL("/dashboard/integrations",redirectOrigin);
 if(brandId&&UUID.test(brandId))url.searchParams.set("brandId",brandId);
 url.searchParams.set("canvaStatus",status);
 const res=NextResponse.redirect(url,303);
 res.cookies.set(COOKIE,"",{...cookieOpts,maxAge:0});
 Object.entries(HEADERS).forEach(([k,v])=>res.headers.set(k,v));return res;
}
async function context(brandId:string):Promise<Context|null>{
 if(!UUID.test(brandId))return null;
 const supabase=await createClient();
 const {data:{user},error}=await supabase.auth.getUser();if(error||!user)return null;
 const {data:aal,error:ae}=await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
 if(ae||!aal||(aal.nextLevel==="aal2"&&aal.currentLevel!=="aal2"))return null;
 const {data:brand,error:be}=await supabase.from("brands").select("id,workspace_id,status").eq("id",brandId).maybeSingle();
 if(be||!brand||brand.status==="archived")return null;
 const {data:member,error:me}=await supabase.from("workspace_members").select("user_id").eq("user_id",user.id).eq("workspace_id",brand.workspace_id).maybeSingle();
 if(me||!member)return null;
 const config=canvaConfig(brand.workspace_id);return config?{userId:user.id,workspaceId:brand.workspace_id,brandId,clientId:config.clientId}:null;
}
function rows(_ctx:Context){return createAdminClient().from(TABLE);}
async function read(ctx:Context){const {data,error}=await rows(ctx).select("encrypted_tokens,refresh_lock_until").eq("user_id",ctx.userId).eq("workspace_id",ctx.workspaceId).maybeSingle();if(error)throw new ApiError("Canva connection unavailable.",503);return data;}
function authHeader(ctx:Context){return "Basic "+Buffer.from(ctx.clientId+":"+process.env.ARSTAR_CANVA_CLIENT_SECRET!.trim()).toString("base64");}
function validScopes(scope:unknown){if(scope===undefined)return true;if(typeof scope!=="string")return false;const values=scope.trim().split(/\s+/);return values.includes("design:meta:read")&&values.includes("design:content:read")&&values.every(v=>SCOPES.includes(v));}
async function exchange(ctx:Context,params:Record<string,string>){
 const r=await fetch(API+"/oauth/token",{method:"POST",headers:{Authorization:authHeader(ctx),"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams(params),cache:"no-store",redirect:"error",signal:AbortSignal.timeout(18000)});
 const data=await r.json() as Tokens;
 return {ok:r.ok,data};
}
function record(ctx:Context,data:Tokens):RecordData{
 if(typeof data.access_token!=="string"||typeof data.refresh_token!=="string"||!Number.isFinite(data.expires_in)||Number(data.expires_in)<=60||!validScopes(data.scope))throw new ApiError("Canva did not grant the required renewable read permissions.",409);
 return {...ctx,kind:"canva-tokens",access:data.access_token,refresh:data.refresh_token,expires:Date.now()+Math.min(Number(data.expires_in),14400)*1000};
}
async function access(ctx:Context){
 const row=await read(ctx);if(!row)throw new ApiError("Connect Canva first.",409);
 const old=JSON.parse(await decryptSocialToken(row.encrypted_tokens)) as RecordData;
 if(old.kind!=="canva-tokens"||!same(old,ctx))throw new ApiError("Reconnect Canva.",409);
 if(old.expires>Date.now()+60000)return old.access;
 // Canva rotates refresh tokens; acquire an atomic per-connection lease before using one.
 const lock=new Date(Date.now()+90000).toISOString();
 const {data:acquired,error}=await rows(ctx).update({refresh_lock_until:lock}).eq("user_id",ctx.userId).eq("workspace_id",ctx.workspaceId).eq("encrypted_tokens",row.encrypted_tokens).lt("refresh_lock_until",new Date().toISOString()).select("user_id").maybeSingle();
 if(error||!acquired)throw new ApiError("Canva is renewing access. Try again shortly.",409);
 const unlock=()=>rows(ctx).update({refresh_lock_until:"1970-01-01T00:00:00Z"}).eq("user_id",ctx.userId).eq("workspace_id",ctx.workspaceId).eq("encrypted_tokens",row.encrypted_tokens).eq("refresh_lock_until",lock);
 try{
  const result=await exchange(ctx,{grant_type:"refresh_token",refresh_token:old.refresh,scope:SCOPES.join(" ")});
  if(!result.ok){
   if(result.data.code==="invalid_grant"||result.data.error==="invalid_grant"){await rows(ctx).delete().eq("user_id",ctx.userId).eq("workspace_id",ctx.workspaceId).eq("encrypted_tokens",row.encrypted_tokens).eq("refresh_lock_until",lock);throw new ApiError("Canva authorization expired. Connect again.",409);}
   throw new ApiError("Canva could not renew the connection.",503);
  }
  const next=record(ctx,result.data);
  const {data:saved,error:se}=await rows(ctx).update({encrypted_tokens:await encryptSocialToken(JSON.stringify(next)),refresh_lock_until:"1970-01-01T00:00:00Z"}).eq("user_id",ctx.userId).eq("workspace_id",ctx.workspaceId).eq("encrypted_tokens",row.encrypted_tokens).eq("refresh_lock_until",lock).select("user_id").maybeSingle();
  if(se||!saved)throw new ApiError("Canva connection changed. Check connection status.",409);
  return next.access;
 }finally{await unlock();}
}
async function canva(token:string,path:string,body?:object){
 const res=await fetch(API+path,{method:body?"POST":"GET",headers:{Authorization:"Bearer "+token,...(body?{"Content-Type":"application/json"}:{})},body:body?JSON.stringify(body):undefined,cache:"no-store",redirect:"error",signal:AbortSignal.timeout(18000)});
 const data=await res.json();
 if(!res.ok)throw new ApiError(res.status===429?"Canva is rate limiting requests. Try again shortly.":res.status===401?"Canva authorization is no longer valid. Reconnect.":"Canva request failed (HTTP "+res.status+").",res.status===429?429:res.status===401?409:502);
 return data;
}
function canvaThumbnail(value:unknown){
 if(typeof value!=="string"||value.length>8192)return null;
 try{const u=new URL(value);return u.protocol==="https:"&&!u.username&&!u.password&&!u.port&&["document-export.canva.com","media.canva.com","media-public.canva.com"].includes(u.hostname)?value:null;}catch{return null;}
}
async function previewImage(value:unknown){
 const url=canvaThumbnail(value);if(!url)return null;
 try{
  const res=await fetch(url,{cache:"no-store",redirect:"error",signal:AbortSignal.timeout(10000)});
  if(!res.ok||!res.body)return null;
  const max=2_000_000;
  if(Number(res.headers.get("content-length"))>max){await res.body.cancel();return null;}
  const reader=res.body.getReader(),parts:Uint8Array<ArrayBuffer>[]=[];let total=0;
  try{while(true){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>max){await reader.cancel();return null;}parts.push(new Uint8Array(value));}}finally{reader.releaseLock();}
  const blob=new Blob(parts);
  const signature=sniffMediaSignature(new Uint8Array(await blob.slice(0,8192).arrayBuffer()));
  const mime=signature==="png"?"image/png":signature==="jpeg"?"image/jpeg":signature==="webp"?"image/webp":null;
  if(!mime)return null;
  return new NextResponse(blob,{headers:{...HEADERS,"Content-Type":mime,"X-Content-Type-Options":"nosniff","Cross-Origin-Resource-Policy":"same-origin"}});
 }catch{return null;}
}
const prefix=(ctx:Context)=>ctx.brandId+"/"+ctx.userId+"/";
function exportUrl(value:unknown){if(typeof value!=="string")throw new ApiError("Canva export URL is missing.",502);const u=new URL(value);if(u.protocol!=="https:"||u.username||u.password||u.port||!(u.hostname==="document-export.canva.com"||u.hostname==="export-download.canva.com"||u.hostname==="media-public.canva.com"))throw new ApiError("Canva returned an unsupported export host.",502);return u.toString();}
async function stage(ctx:Context,url:unknown,name:string){
 const admin=createAdminClient();const {data:bucket,error:be}=await admin.storage.getBucket(BUCKET);
 if(be||!bucket||bucket.public||Number(bucket.file_size_limit)!==LIMIT)throw new ApiError("Private import storage is unavailable.",503);
 const r=await fetch(exportUrl(url),{cache:"no-store",redirect:"error",signal:AbortSignal.timeout(25000)});
 if(!r.ok||!r.body)throw new ApiError("Canva export download failed.",502);
 const length=Number(r.headers.get("content-length"));if(length>LIMIT)throw new ApiError("Export exceeds 25 MB.");
 const reader=r.body.getReader(),parts:Uint8Array<ArrayBuffer>[]=[];let total=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>LIMIT){await reader.cancel();throw new ApiError("Export exceeds 25 MB.");}parts.push(new Uint8Array(value));}}finally{reader.releaseLock();}
 const blob=new Blob(parts,{type:"image/png"});const header=new Uint8Array(await blob.slice(0,8192).arrayBuffer());
 if(sniffMediaSignature(header)!=="png")throw new ApiError("Canva returned a non-PNG or multi-file export. Select one page.");
 const dims=readImageDimensions(header,"png");if(!dims||dims.width*dims.height>100_000_000)throw new ApiError("Export dimensions exceed the supported limit.");
 const storage=admin.storage.from(BUCKET);
 const {data:old}=await storage.list(prefix(ctx).slice(0,-1),{limit:100,sortBy:{column:"created_at",order:"asc"}});
 const stale=(old??[]).filter(x=>/^canva-[0-9a-f-]{36}$/.test(x.name)&&x.created_at&&Date.parse(x.created_at)<Date.now()-3600000).map(x=>prefix(ctx)+x.name);
 if(stale.length)await storage.remove(stale);
 const path=prefix(ctx)+"canva-"+crypto.randomUUID();
 const {error:upload}=await storage.upload(path,blob,{contentType:"image/png",upsert:false});if(upload)throw new ApiError("Could not stage Canva export.",503);
 const {data:signed,error}=await storage.createSignedUrl(path,120);
 if(error||!signed?.signedUrl){await storage.remove([path]);throw new ApiError("Could not authorize export download.",503);}
 return {status:"success",path,url:signed.signedUrl,name:name.replace(/[^a-zA-Z0-9._ -]/g,"-").slice(0,120)+".png",size:total};
}

export async function GET(request:NextRequest){
 const p=request.nextUrl.searchParams;
 const redirectOrigin=resolveIntegrationOrigin(request);
 try{
  if(p.get("action")==="connect"){
   if(request.headers.get("sec-fetch-site")==="cross-site")return resultPage("not_authorized",undefined,redirectOrigin);
   const ctx=await context(p.get("brandId")??"");if(!ctx)return resultPage("not_authorized",undefined,redirectOrigin);
   const state:State={...ctx,kind:"canva-oauth",nonce:randomBytes(32).toString("base64url"),verifier:randomBytes(48).toString("base64url"),expires:Date.now()+600000};
   const url=new URL("https://www.canva.com/api/oauth/authorize");
   url.search=new URLSearchParams({client_id:ctx.clientId,redirect_uri:CALLBACK,response_type:"code",scope:SCOPES.join(" "),state:state.nonce,code_challenge:createHash("sha256").update(state.verifier).digest("base64url"),code_challenge_method:"S256"}).toString();
   const res=NextResponse.redirect(url,303);Object.entries(HEADERS).forEach(([k,v])=>res.headers.set(k,v));res.cookies.set(COOKIE,await encryptSocialToken(JSON.stringify(state)),{...cookieOpts,maxAge:600});return res;
  }
  const raw=request.cookies.get(COOKIE)?.value;if(!raw)return resultPage("expired",undefined,redirectOrigin);
  const state=JSON.parse(await decryptSocialToken(raw)) as State;
  if(state.kind!=="canva-oauth"||state.expires<Date.now()||state.nonce!==p.get("state"))return resultPage("expired",undefined,redirectOrigin);
  const ctx=await context(state.brandId);if(!ctx||!same(ctx,state))return resultPage("not_authorized",undefined,redirectOrigin);
  if(p.get("error")||!p.get("code"))return resultPage("cancelled",ctx.brandId,redirectOrigin);
  const result=await exchange(ctx,{grant_type:"authorization_code",code:p.get("code")!,code_verifier:state.verifier,redirect_uri:CALLBACK});
  if(!result.ok)return resultPage("authorization_failed",ctx.brandId,redirectOrigin);
  const saved=record(ctx,result.data);
  const {error}=await rows(ctx).upsert({user_id:ctx.userId,workspace_id:ctx.workspaceId,encrypted_tokens:await encryptSocialToken(JSON.stringify(saved)),refresh_lock_until:"1970-01-01T00:00:00Z",connected_at:new Date().toISOString()},{onConflict:"user_id,workspace_id"});
  return resultPage(error?"storage_failed":"connected",ctx.brandId,redirectOrigin);
 }catch{return resultPage("authorization_failed",undefined,redirectOrigin);}
}
export async function POST(request:NextRequest){
 if(!isApprovedIntegrationOrigin(request.headers.get("origin")))return json({error:"Invalid origin."},403);
 try{
  const input=await request.json();
  const ctx=await context(typeof input?.brandId==="string"?input.brandId:"");if(!ctx)return json({error:"Canva is unavailable for this brand."},403);
  if(input.action==="status")return json({configured:true,connected:Boolean(await read(ctx))});
  if(input.action==="disconnect"){
   const {error}=await rows(ctx).delete().eq("user_id",ctx.userId).eq("workspace_id",ctx.workspaceId);
   if(error)throw new ApiError("Could not disconnect.",503);return json({connected:false});
  }
  if(input.action==="discard"){
   const path=typeof input.path==="string"?input.path:"";if(!path.startsWith(prefix(ctx))||!/^canva-[0-9a-f-]{36}$/.test(path.slice(prefix(ctx).length)))throw new ApiError("Invalid import reference.",403);
   const {error}=await createAdminClient().storage.from(BUCKET).remove([path]);if(error)throw new ApiError("Temporary file cleanup failed.",503);return json({discarded:true});
  }
  if(!["list","export","poll","preview"].includes(input.action))throw new ApiError("Invalid action.");
  const token=await access(ctx);
  if(input.action==="preview"){
   const id=typeof input.designId==="string"?input.designId:"";
   if(!ID.test(id))throw new ApiError("Invalid design.");
   // Resolve the URL exclusively from the authenticated provider API.
   // Never fetch a URL supplied by the browser.
   const data=await canva(token,"/designs/"+encodeURIComponent(id));
   if(data.design?.id!==id)throw new ApiError("Design unavailable.",404);
   const preview=await previewImage(data.design.thumbnail?.url);
   if(!preview)return json({error:"Canva did not return an available preview."},404);
   return preview;
  }
  if(input.action==="list"){
   const p=new URLSearchParams();if(typeof input.query==="string"&&input.query.trim())p.set("query",input.query.trim().slice(0,100));if(typeof input.continuation==="string"&&input.continuation.length<=4096)p.set("continuation",input.continuation);
   const data=await canva(token,"/designs?"+p.toString());
   const items=(Array.isArray(data.items)?data.items:[]).slice(0,100).filter((x:{id?:string})=>typeof x.id==="string"&&ID.test(x.id)).map((x:{id:string;title?:string;page_count?:number;updated_at?:number;thumbnail?:{url?:string}})=>({id:x.id,title:String(x.title||"Untitled design").slice(0,160),pages:Number.isSafeInteger(x.page_count)&&Number(x.page_count)>0?Number(x.page_count):null,updatedAt:Number.isSafeInteger(x.updated_at)&&Number(x.updated_at)>0?Number(x.updated_at):null,thumbnail:canvaThumbnail(x.thumbnail?.url)}));
   return json({items,continuation:typeof data.continuation==="string"?data.continuation:null});
  }
  if(input.action==="export"){
   const id=typeof input.designId==="string"?input.designId:"";const page=Number(input.page);
   if(!ID.test(id)||!Number.isSafeInteger(page)||page<1||page>10000)throw new ApiError("Select a design and valid page.");
   const design=await canva(token,"/designs/"+encodeURIComponent(id));const info=design.design;
   if(!info||info.id!==id||(Number.isSafeInteger(info.page_count)&&page>info.page_count))throw new ApiError("Design or page unavailable.");
   const data=await canva(token,"/exports",{design_id:id,format:{type:"png",pages:[page]}});
   if(typeof data.job?.id!=="string"||!ID.test(data.job.id))throw new ApiError("Canva export could not start.",502);
   const ticket:Ticket={...ctx,kind:"canva-export",jobId:data.job.id,name:String(info.title||"Canva design").slice(0,100)+"-"+page,expires:Date.now()+300000};
   return json({ticket:await encryptSocialToken(JSON.stringify(ticket))});
  }
  if(typeof input.ticket!=="string"||input.ticket.length>4000)throw new ApiError("Invalid export reference.");
  const ticket=JSON.parse(await decryptSocialToken(input.ticket)) as Ticket;
  if(ticket.kind!=="canva-export"||!same(ctx,ticket)||ctx.brandId!==ticket.brandId||ticket.expires<Date.now()||!ID.test(ticket.jobId))throw new ApiError("Export expired or unavailable.",403);
  const data=await canva(token,"/exports/"+encodeURIComponent(ticket.jobId));
  if(data.job?.status==="in_progress")return json({status:"in_progress"});
  if(data.job?.status!=="success"||!Array.isArray(data.job.urls)||data.job.urls.length!==1)throw new ApiError("Canva could not export this page as PNG. Try a supported design.");
  return json(await stage(ctx,data.job.urls[0],ticket.name));
 }catch(error){return error instanceof ApiError?json({error:error.message},error.status):json({error:"Canva request could not complete."},503);}
}
