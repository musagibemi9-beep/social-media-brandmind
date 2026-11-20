import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { getValidSocialAccessToken } from "@/lib/social/social-token-lifecycle";

const META_VERSION = process.env.META_GRAPH_API_VERSION || "v24.0";
type Account = {
 id:string;brand_id:string; platform:string;provider_account_id:string;
 access_token_encrypted:string|null;refresh_token_encrypted:string|null;
 token_expires_at:string|null;refresh_token_expires_at:string|null;
 status:string;scopes:string[]|null;metadata:Record<string,unknown>|null;
};
type ExternalPost={provider_post_id:string;caption:string;permalink:string|null;media_url:string|null;published_at:string|null;metrics:Record<string,number>};

function plain(value:unknown):string{return typeof value==="string"?value:""}
function goodHttps(value:unknown):string|null{if(typeof value!=="string")return null;try{const url=new URL(value);return url.protocol==="https:"?url.href:null}catch{return null}}
function positive(value:unknown):number|undefined{if(typeof value!=="number"||!Number.isFinite(value))return undefined;return Math.max(0,Math.round(value))}
function errorMessage(data:Record<string,unknown>,fallback:string){const e=data.error&&typeof data.error==="object"?data.error as Record<string,unknown>:{};return plain(e.message)||fallback}
async function graphPage(url:URL,token:string){
 url.searchParams.set("access_token",token);
 const response=await fetch(url,{cache:"no-store",signal:AbortSignal.timeout(18000)});
 const payload=await response.json().catch(()=>({})) as Record<string,unknown>;
 if(!response.ok)throw new Error(errorMessage(payload,"Social platform rejected this import. Reconnect the account or check read permissions."));
 return Array.isArray(payload.data)?payload.data as Record<string,unknown>[]:[];
}
async function facebook(account:Account,token:string):Promise<ExternalPost[]>{
 const url=new URL(`https://graph.facebook.com/${META_VERSION}/${encodeURIComponent(account.provider_account_id)}/posts`);
 url.searchParams.set("fields","id,message,created_time,permalink_url,full_picture,shares,likes.limit(0).summary(true),comments.limit(0).summary(true)");
 url.searchParams.set("limit","25");
 const rows=await graphPage(url,token);
 return rows.filter(r=>plain(r.id)).map(r=>({
  provider_post_id:plain(r.id),caption:plain(r.message),permalink:goodHttps(r.permalink_url),media_url:goodHttps(r.full_picture),
  published_at:plain(r.created_time)||null,
  metrics:{likes:positive((r.likes as any)?.summary?.total_count)??0,comments:positive((r.comments as any)?.summary?.total_count)??0,shares:positive((r.shares as any)?.count)??0},
 }));
}
async function instagram(account:Account,token:string):Promise<ExternalPost[]>{
 const direct=account.metadata?.connectionMethod==="instagram_login";
 const host=direct?"https://graph.instagram.com":"https://graph.facebook.com/"+META_VERSION;
 const url=new URL(`${host}/${encodeURIComponent(account.provider_account_id)}/media`);
 url.searchParams.set("fields","id,caption,timestamp,permalink,media_url,thumbnail_url,like_count,comments_count");
 url.searchParams.set("limit","25");
 const rows=await graphPage(url,token);
 return rows.filter(r=>plain(r.id)).map(r=>({
  provider_post_id:plain(r.id),caption:plain(r.caption),permalink:goodHttps(r.permalink),
  media_url:goodHttps(r.thumbnail_url)||goodHttps(r.media_url),published_at:plain(r.timestamp)||null,
  metrics:{likes:positive(r.like_count)??0,comments:positive(r.comments_count)??0}
 }));
}
async function bluesky(account:Account):Promise<ExternalPost[]>{
 const actor=account.provider_account_id;
 if(!/^did:[a-z0-9]+:[A-Za-z0-9._:%-]+$/.test(actor))throw new Error("The Bluesky account identifier needs to be reconnected.");
 const url=new URL("https://public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed");url.searchParams.set("actor",actor);url.searchParams.set("limit","25");url.searchParams.set("filter","posts_no_replies");
 const response=await fetch(url,{cache:"no-store",signal:AbortSignal.timeout(18000)});
 if(!response.ok)throw new Error("Could not read the Bluesky public feed.");
 const payload=await response.json() as {feed?:Array<{post?:{uri?:string;cid?:string;record?:{text?:string;createdAt?:string};likeCount?:number;replyCount?:number;repostCount?:number;embed?:{images?:Array<{thumb?:string}>}}}>};
 return (payload.feed||[]).flatMap(({post})=>{
  if(!post?.uri)return[];
  const rkey=post.uri.split("/").pop();
  const handle=typeof account.metadata?.handle==="string"?account.metadata.handle:account.provider_account_id;
  return [{provider_post_id:post.uri,caption:post.record?.text||"",permalink:rkey?`https://bsky.app/profile/${encodeURIComponent(handle)}/post/${encodeURIComponent(rkey)}`:null,
    media_url:goodHttps(post.embed?.images?.[0]?.thumb),published_at:post.record?.createdAt||null,
    metrics:{likes:positive(post.likeCount)??0,comments:positive(post.replyCount)??0,shares:positive(post.repostCount)??0}}];
 });
}

/** Imports only the most recent provider page per invocation. No publishing jobs are created. */
export async function importRecentExternalPosts(accountId:string,brandId:string){
 const admin=createAdminClient();
 const {data:account,error}=await admin.from("social_accounts").select("id,brand_id,platform,provider_account_id,access_token_encrypted,refresh_token_encrypted,token_expires_at,refresh_token_expires_at,status,scopes,metadata").eq("id",accountId).eq("brand_id",brandId).maybeSingle();
 if(error||!account)throw new Error("Connected account not found in this brand.");
 const a=account as Account;
 if(a.status!=="connected")throw new Error("Reconnect this account before importing posts.");
 if((a.metadata as Record<string,unknown>|null)?.brandmindArchived)throw new Error("This account is archived.");
 if(!["facebook","instagram","bluesky"].includes(a.platform))throw new Error("Historical import for this network is not yet available.");
 const scopes=Array.isArray(a.scopes)?a.scopes:[];
 if(a.platform==="facebook"&&!scopes.includes("pages_read_engagement")&&!scopes.includes("pages_read_user_content"))throw new Error("Facebook post reading permission is missing. Reconnect your Page with read access.");
 if(a.platform==="instagram"&&!scopes.some(s=>["instagram_basic","instagram_business_basic"].includes(s)))throw new Error("Instagram media reading permission is missing. Reconnect with media access.");
 let posts:ExternalPost[];
 if(a.platform==="bluesky")posts=await bluesky(a);
 else{const token=await getValidSocialAccessToken(a);posts=a.platform==="facebook"?await facebook(a,token):await instagram(a,token);}
 const rows=posts.filter(p=>p.published_at&&!Number.isNaN(Date.parse(p.published_at))).map(p=>({
   brand_id:brandId,social_account_id:a.id,platform:a.platform,provider_post_id:p.provider_post_id,
   caption:p.caption.slice(0,10000),permalink:p.permalink,media_url:p.media_url,published_at:p.published_at,metrics:p.metrics,synced_at:new Date().toISOString()
 }));
 if(!rows.length)return{platform:a.platform,fetched:posts.length,imported:0,limit:25};
 const {error:writeError}=await admin.from("social_post_archive").upsert(rows,{onConflict:"social_account_id,provider_post_id"});
 if(writeError)throw new Error("Import storage is unavailable. Confirm the database migration is applied.");
 return {platform:a.platform,fetched:posts.length,imported:rows.length,limit:25};
}
