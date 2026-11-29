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
type ExternalPost={provider_post_id:string;caption:string;permalink:string|null;media_url:string|null;published_at:string|null;metrics:Record<string,number|null>};

function plain(value:unknown):string{return typeof value==="string"?value:""}
function goodHttps(value:unknown):string|null{if(typeof value!=="string")return null;try{const url=new URL(value);return url.protocol==="https:"?url.href:null}catch{return null}}
function positive(value:unknown):number|undefined{if(typeof value!=="number"||!Number.isFinite(value))return undefined;return Math.max(0,Math.round(value))}
function errorMessage(data:Record<string,unknown>,fallback:string){const e=data.error&&typeof data.error==="object"?data.error as Record<string,unknown>:{};return plain(e.message)||fallback}
async function graphPage(url:URL,token:string){
 url.searchParams.set("access_token",token);
 const response=await fetch(url,{cache:"no-store",signal:AbortSignal.timeout(18000)});
 const payload=await response.json().catch(()=>({})) as Record<string,unknown>;
 if(!response.ok)throw new Error(errorMessage(payload,"Social platform rejected this import. Reconnect the account or check read permissions."));
 const paging=payload.paging&&typeof payload.paging==="object"?payload.paging as Record<string,unknown>:{};
 const cursors=paging.cursors&&typeof paging.cursors==="object"?paging.cursors as Record<string,unknown>:{};
 return {rows:Array.isArray(payload.data)?payload.data as Record<string,unknown>[]:[],nextCursor:plain(cursors.after)||null};
}
async function facebook(account:Account,token:string,cursor:string|null):Promise<{posts:ExternalPost[];nextCursor:string|null}>{
 const url=new URL(`https://graph.facebook.com/${META_VERSION}/${encodeURIComponent(account.provider_account_id)}/posts`);
 url.searchParams.set("fields","id,message,created_time,permalink_url,full_picture,shares,likes.limit(0).summary(true),comments.limit(0).summary(true)");
 url.searchParams.set("limit","25");if(cursor)url.searchParams.set("after",cursor);
 const {rows,nextCursor}=await graphPage(url,token);
 return {posts:rows.filter(r=>plain(r.id)).map(r=>({
  provider_post_id:plain(r.id),caption:plain(r.message),permalink:goodHttps(r.permalink_url),media_url:goodHttps(r.full_picture),
  published_at:plain(r.created_time)||null,
  metrics:{
    likes:positive((r.likes as {summary?:{total_count?:unknown}}|undefined)?.summary?.total_count)??null,
    comments:positive((r.comments as {summary?:{total_count?:unknown}}|undefined)?.summary?.total_count)??null,
    shares:positive((r.shares as {count?:unknown}|undefined)?.count)??null
  },
 })),nextCursor};
}
async function instagram(account:Account,token:string,cursor:string|null):Promise<{posts:ExternalPost[];nextCursor:string|null}>{
 const direct=account.metadata?.connectionMethod==="instagram_login";
 const host=direct?"https://graph.instagram.com":"https://graph.facebook.com/"+META_VERSION;
 const url=new URL(`${host}/${encodeURIComponent(account.provider_account_id)}/media`);
 url.searchParams.set("fields","id,caption,timestamp,permalink,media_url,thumbnail_url,like_count,comments_count");
 url.searchParams.set("limit","25");if(cursor)url.searchParams.set("after",cursor);
 const {rows,nextCursor}=await graphPage(url,token);
 return {posts:rows.filter(r=>plain(r.id)).map(r=>({
  provider_post_id:plain(r.id),caption:plain(r.caption),permalink:goodHttps(r.permalink),
  media_url:goodHttps(r.thumbnail_url)||goodHttps(r.media_url),published_at:plain(r.timestamp)||null,
  metrics:{likes:positive(r.like_count)??null,comments:positive(r.comments_count)??null}
 })),nextCursor};
}
async function bluesky(account:Account,cursor:string|null):Promise<{posts:ExternalPost[];nextCursor:string|null}>{
 const actor=account.provider_account_id;
 if(!/^did:[a-z0-9]+:[A-Za-z0-9._:%-]+$/.test(actor))throw new Error("The Bluesky account identifier needs to be reconnected.");
 const url=new URL("https://public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed");url.searchParams.set("actor",actor);url.searchParams.set("limit","25");url.searchParams.set("filter","posts_no_replies");if(cursor)url.searchParams.set("cursor",cursor);
 const response=await fetch(url,{cache:"no-store",signal:AbortSignal.timeout(18000)});
 if(!response.ok)throw new Error("Could not read the Bluesky public feed.");
 const payload=await response.json() as {cursor?:string;feed?:Array<{post?:{uri?:string;cid?:string;author?:{did?:string};record?:{text?:string;createdAt?:string};likeCount?:number;replyCount?:number;repostCount?:number;embed?:{images?:Array<{thumb?:string}>}}}>};
 return {posts:(payload.feed||[]).flatMap(({post})=>{
  if(!post?.uri || post.author?.did !== actor)return[];
  const rkey=post.uri.split("/").pop();
  const handle=typeof account.metadata?.handle==="string"?account.metadata.handle:account.provider_account_id;
  return [{provider_post_id:post.uri,caption:post.record?.text||"",permalink:rkey?`https://bsky.app/profile/${encodeURIComponent(handle)}/post/${encodeURIComponent(rkey)}`:null,
    media_url:goodHttps(post.embed?.images?.[0]?.thumb),published_at:post.record?.createdAt||null,
    metrics:{likes:positive(post.likeCount)??0,comments:positive(post.replyCount)??0,shares:positive(post.repostCount)??0}}];
 }),nextCursor:plain(payload.cursor)||null};
}

async function youtube(account:Account,token:string,cursor:string|null):Promise<{posts:ExternalPost[];nextCursor:string|null}>{
 const headers={Authorization:"Bearer "+token};
 const channelUrl=new URL("https://www.googleapis.com/youtube/v3/channels");
 channelUrl.searchParams.set("part","contentDetails");channelUrl.searchParams.set("id",account.provider_account_id);
 const channelResponse=await fetch(channelUrl,{headers,cache:"no-store",signal:AbortSignal.timeout(15000)});
 const channelPayload=await channelResponse.json().catch(()=>({})) as {items?:Array<{contentDetails?:{relatedPlaylists?:{uploads?:string}}}>};
 if(!channelResponse.ok)throw new Error("YouTube channel reading is unavailable. Reconnect and approve read access.");
 const uploads=channelPayload.items?.[0]?.contentDetails?.relatedPlaylists?.uploads;
 if(!uploads)throw new Error("YouTube did not return an uploads playlist.");
 const listUrl=new URL("https://www.googleapis.com/youtube/v3/playlistItems");
 listUrl.searchParams.set("part","snippet,contentDetails");
 listUrl.searchParams.set("playlistId",uploads);
 listUrl.searchParams.set("maxResults","25");
 if(cursor)listUrl.searchParams.set("pageToken",cursor);
 const listResponse=await fetch(listUrl,{headers,cache:"no-store",signal:AbortSignal.timeout(15000)});
 const listPayload=await listResponse.json().catch(()=>({})) as {
  nextPageToken?:string;items?:Array<{contentDetails?:{videoId?:string;videoPublishedAt?:string};snippet?:{title?:string;description?:string;publishedAt?:string;thumbnails?:{medium?:{url?:string}}}}>
 };
 if(!listResponse.ok)throw new Error("YouTube upload history could not be retrieved.");
 const videos=listPayload.items??[];
 const videoIds=videos.map(v=>v.contentDetails?.videoId).filter((id):id is string=>!!id);
 const counts=new Map<string,{viewCount?:string;likeCount?:string;commentCount?:string}>();
 if(videoIds.length){
   const statsUrl=new URL("https://www.googleapis.com/youtube/v3/videos");
   statsUrl.searchParams.set("part","statistics");statsUrl.searchParams.set("id",videoIds.join(","));
   const statsResponse=await fetch(statsUrl,{headers,cache:"no-store",signal:AbortSignal.timeout(15000)});
   if(statsResponse.ok){
     const body=await statsResponse.json() as {items?:Array<{id:string;statistics?:{viewCount?:string;likeCount?:string;commentCount?:string}}>} ;
     for(const video of body.items||[])counts.set(video.id,video.statistics||{});
   }
 }
 const numberOrNull=(s:unknown)=>typeof s==="string"&&/^\\d+$/.test(s)?Number(s):null;
 return {posts:videos.flatMap(video=>{
   const id=video.contentDetails?.videoId;if(!id)return[];
   const stats=counts.get(id);
   return [{
     provider_post_id:id,caption:video.snippet?.description||video.snippet?.title||"",
     permalink:"https://www.youtube.com/watch?v="+encodeURIComponent(id),
     media_url:goodHttps(video.snippet?.thumbnails?.medium?.url),
     published_at:video.contentDetails?.videoPublishedAt||video.snippet?.publishedAt||null,
     metrics:{views:numberOrNull(stats?.viewCount),likes:numberOrNull(stats?.likeCount),comments:numberOrNull(stats?.commentCount)}
   }];
 }),nextCursor:plain(listPayload.nextPageToken)||null};
}

/** Imports only the most recent provider page per invocation. No publishing jobs are created. */
export async function importRecentExternalPosts(accountId:string,brandId:string){
 const admin=createAdminClient();
 const {data:account,error}=await admin.from("social_accounts").select("id,brand_id,platform,provider_account_id,access_token_encrypted,refresh_token_encrypted,token_expires_at,refresh_token_expires_at,status,scopes,metadata").eq("id",accountId).eq("brand_id",brandId).maybeSingle();
 if(error||!account)throw new Error("Connected account not found in this brand.");
 const a=account as Account;
 if(a.status!=="connected")throw new Error("Reconnect this account before importing posts.");
 if((a.metadata as Record<string,unknown>|null)?.brandmindArchived)throw new Error("This account is archived.");
 if(!["facebook","instagram","bluesky","youtube"].includes(a.platform))throw new Error("Historical import for this network is not yet available.");
 const scopes=Array.isArray(a.scopes)?a.scopes:[];
 if(a.platform==="facebook"&&!scopes.includes("pages_read_engagement")&&!scopes.includes("pages_read_user_content"))throw new Error("Facebook post reading permission is missing. Reconnect your Page with read access.");
 if(a.platform==="youtube"&&!scopes.includes("https://www.googleapis.com/auth/youtube.readonly"))throw new Error("YouTube read permission is missing. Reconnect your channel.");
 if(a.platform==="instagram"&&!scopes.some(s=>["instagram_basic","instagram_business_basic"].includes(s)))throw new Error("Instagram media reading permission is missing. Reconnect with media access.");
 const {data:state,error:stateError}=await admin.from("social_post_import_state").select("next_cursor,history_complete,imported_count").eq("social_account_id",a.id).maybeSingle();
 if(stateError)throw new Error("Import state is unavailable.");
 const cursor=state&&!state.history_complete?state.next_cursor:null;
 let result:{posts:ExternalPost[];nextCursor:string|null};
 if(a.platform==="bluesky")result=await bluesky(a,cursor);
 else{const token=await getValidSocialAccessToken(a);result=a.platform==="facebook"?await facebook(a,token,cursor):a.platform==="instagram"?await instagram(a,token,cursor):await youtube(a,token,cursor);}
 const {posts,nextCursor}=result;
 const uniquePosts=[...new Map(posts.filter(p=>p.provider_post_id).map(p=>[p.provider_post_id,p])).values()];
 const rows=uniquePosts.filter(p=>p.published_at&&!Number.isNaN(Date.parse(p.published_at))).map(p=>({
   brand_id:brandId,social_account_id:a.id,platform:a.platform,provider_post_id:p.provider_post_id,
   caption:p.caption.slice(0,10000),permalink:p.permalink,media_url:p.media_url,published_at:p.published_at,metrics:p.metrics,synced_at:new Date().toISOString()
 }));
 if(rows.length){
   const {error:writeError}=await admin.from("social_post_archive").upsert(rows,{onConflict:"social_account_id,provider_post_id"});
   if(writeError)throw new Error("Import storage is unavailable. Confirm the database migration is applied.");
 }
 const finished=!nextCursor||!rows.length;
 const {error:cursorError}=await admin.from("social_post_import_state").upsert({
    social_account_id:a.id,brand_id:brandId,next_cursor:finished?null:nextCursor,
    history_complete:finished,last_imported_at:new Date().toISOString(),
    imported_count:(cursor?(state?.imported_count||0):0)+rows.length,last_error:null,updated_at:new Date().toISOString()
 },{onConflict:"social_account_id"});
 if(cursorError)throw new Error("Posts imported but pagination progress could not be saved.");
 return {platform:a.platform,fetched:posts.length,imported:rows.length,limit:25,moreAvailable:!finished};
}
