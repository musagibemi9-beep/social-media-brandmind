import { validateProviderPostUrl } from "./manual-recovery-validation";

export type ReceiptVisibilityState = "public_visible" | "provider_found" | "not_found" | "unverified";
export type ReceiptCheck = {
  state: ReceiptVisibilityState;
  message: string;
  providerPermalink: string | null;
  providerIdentity: string | null;
  responseStatus: number | null;
};
export type ReceiptAccount = {
  platform: string;
  providerAccountId: string;
  connectionMethod?: string | null;
  accessToken?: string | null;
  scopes?: readonly string[];
};
type VerifyOptions = { fetchImpl?: typeof fetch; graphVersion?: string; linkedinVersion?: string };

function outcome(state: ReceiptVisibilityState, message: string, status: number | null = null,
  permalink: string | null = null, identity: string | null = null): ReceiptCheck {
  return {state,message,responseStatus:status,providerPermalink:permalink,providerIdentity:identity};
}

export function acceptedPostLink(platform: string, providerPostId: string, providerAccountId: string): string | null {
  if (platform==="bluesky") {
    const found=/^at:\/\/(did:[^/]+)\/app\.bsky\.feed\.post\/([a-zA-Z0-9]+)$/.exec(providerPostId);
    return found && found[1]===providerAccountId
      ? "https://bsky.app/profile/"+encodeURIComponent(found[1])+"/post/"+found[2] : null;
  }
  if (platform==="linkedin" && /^urn:li:(share|ugcPost):\d+$/.test(providerPostId)) {
    return "https://www.linkedin.com/feed/update/"+providerPostId+"/";
  }
  if (platform==="facebook" && /^\d+_\d+$/.test(providerPostId)) {
    const [pageId,postId]=providerPostId.split("_");
    return pageId===providerAccountId
      ? "https://www.facebook.com/"+pageId+"/posts/"+postId : null;
  }
  if (platform==="x" && /^\d+$/.test(providerPostId)) {
    return "https://x.com/i/web/status/"+providerPostId;
  }
  if (platform==="youtube" && /^[A-Za-z0-9_-]{6,64}$/.test(providerPostId)) {
    return "https://www.youtube.com/watch?v="+encodeURIComponent(providerPostId);
  }
  if (platform==="pinterest" && /^\d+$/.test(providerPostId)) {
    return "https://www.pinterest.com/pin/"+providerPostId+"/";
  }
  return null;
}

function validatedPermalink(raw: unknown, platform: string): string | null {
  return validateProviderPostUrl(platform, raw);
}

async function json(response: Response): Promise<Record<string,unknown>> {
  const data:unknown=await response.json().catch(()=>null);
  return data&&typeof data==="object"&&!Array.isArray(data)
    ? data as Record<string,unknown>:{};
}
function getString(v: unknown): string | null {return typeof v==="string"&&v.trim()?v:null;}

export async function verifyProviderReceipt(
  postId: string,
  account: ReceiptAccount,
  options: VerifyOptions = {},
): Promise<ReceiptCheck> {
  const platform=account.platform.toLowerCase();
  const get=options.fetchImpl??fetch;
  if(!postId.trim())return outcome("unverified","There is no provider post ID to verify.");
  if(platform==="bluesky"){
    const link=acceptedPostLink("bluesky",postId,account.providerAccountId);
    if(!link)return outcome("unverified","The stored post URI does not match this Bluesky account.");
    try {
      const url="https://public.api.bsky.app/xrpc/app.bsky.feed.getPostThread?uri="+encodeURIComponent(postId);
      const response=await get(url,{method:"GET",redirect:"manual",cache:"no-store",signal:AbortSignal.timeout(8500)});
      const data=await json(response);
      if(response.status===400 && data.error==="NotFound"){
        return outcome("not_found","Bluesky's public API reports this post is not found. It may have been deleted after initial acceptance.",400,link);
      }
      const thread=data.thread as Record<string,unknown>|undefined;
      const post=thread?.post as Record<string,unknown>|undefined;
      const author=post?.author as Record<string,unknown>|undefined;
      if(response.ok && post?.uri===postId && author?.did===account.providerAccountId){
        return outcome("public_visible","Verified through Bluesky's public AppView.",response.status,link,getString(author.handle));
      }
      return outcome("unverified","Bluesky did not return a matching public post. No repost was attempted.",response.status);
    }catch {return outcome("unverified","Bluesky visibility could not be checked due to a read-only network error.");}
  }
  if(platform==="linkedin"){
    const scopes=account.scopes??[];
    const organization=/^urn:li:organization:/i.test(account.providerAccountId);
    const scope=organization?"r_organization_social":"r_member_social";
    if(!scopes.includes(scope)){
      return outcome("unverified","LinkedIn read permission ("+scope+") is not granted. A publish receipt does not establish visibility.",
        null,acceptedPostLink(platform,postId,account.providerAccountId));
    }
    if(!account.accessToken)return outcome("unverified","LinkedIn's read-only check needs a valid access token.");
    if(!/^urn:li:(share|ugcPost):\d+$/.test(postId))return outcome("unverified","LinkedIn provider receipt is not a valid post URN.");
    try {
      const response=await get("https://api.linkedin.com/rest/posts/"+encodeURIComponent(postId)+"?viewContext=READER",{
        method:"GET",redirect:"manual",cache:"no-store",signal:AbortSignal.timeout(8500),
        headers:{Authorization:"Bearer "+account.accessToken,
          "Linkedin-Version":options.linkedinVersion??"202608",
          "X-Restli-Protocol-Version":"2.0.0"},
      });
      const data=await json(response);
      if(response.ok && data.id===postId && data.lifecycleState==="PUBLISHED"){
        return outcome("provider_found","LinkedIn's reader view returned a published post. External public visibility still depends on LinkedIn privacy settings.",
          response.status,acceptedPostLink(platform,postId,account.providerAccountId));
      }
      return outcome("unverified","LinkedIn did not confirm a published reader-view post; authorization or visibility may differ.",response.status);
    }catch {return outcome("unverified","LinkedIn's read-only verification request failed.");}
  }
  if(platform==="facebook"||platform==="instagram"){
    if(!account.accessToken){
      return outcome("unverified","The old provider token is unavailable; this check did not reconnect or change the account.");
    }
    if(platform==="facebook" && (!/^\d+_\d+$/.test(postId) ||
        postId.split("_")[0]!==account.providerAccountId)){
      return outcome("unverified","The Facebook receipt does not match the connected Page ID.");
    }
    if(platform==="instagram"&&!/^\d+$/.test(postId)){
      return outcome("unverified","Instagram media receipt format is invalid.");
    }
    const version=options.graphVersion??"v24.0";
    const direct=platform==="instagram"&&account.connectionMethod==="instagram_login";
    const domain=direct?"graph.instagram.com":"graph.facebook.com";
    const fields=platform==="facebook"?"id,permalink_url":"id,permalink,username,media_type";
    try{
      const response=await get("https://"+domain+"/"+version+"/"+encodeURIComponent(postId)+
        "?fields="+encodeURIComponent(fields),{
        method:"GET",redirect:"manual",cache:"no-store",signal:AbortSignal.timeout(8500),
        headers:{Authorization:"Bearer "+account.accessToken},
      });
      const data=await json(response);
      if(response.ok && data.id===postId){
        const url=validatedPermalink(data[platform==="facebook"?"permalink_url":"permalink"],platform)
          ??acceptedPostLink(platform,postId,account.providerAccountId);
        const nativeIdentity=getString(data.username);
        return outcome("provider_found",
          platform==="facebook"?"Facebook's Graph API returned this Page post; check its privacy and native Page feed.":
          "Instagram's Graph API returned this media. Check the returned @username to confirm the destination account.",
          response.status,url,nativeIdentity);
      }
      return outcome("unverified","Meta did not return a matching post. It may be missing, inaccessible, or denied by account permissions.",response.status);
    }catch{return outcome("unverified","Meta's read-only post lookup timed out or was unavailable.");}
  }
  if(platform==="x"){
    if(!/^\d+$/.test(postId))return outcome("unverified","The X receipt ID is invalid.");
    if(!account.accessToken||!account.scopes?.includes("tweet.read")){
      return outcome("unverified","X read permission is not available for this token.",
        null,acceptedPostLink(platform,postId,account.providerAccountId));
    }
    try{
      const response=await get("https://api.x.com/2/tweets/"+postId+"?tweet.fields=author_id",{
        method:"GET",redirect:"manual",cache:"no-store",signal:AbortSignal.timeout(8500),
        headers:{Authorization:"Bearer "+account.accessToken},
      });
      const data=await json(response);
      const tweet=data.data as Record<string,unknown>|undefined;
      if(response.ok&&tweet?.id===postId&&tweet.author_id===account.providerAccountId)
        return outcome("provider_found","X API returned a post authored by the connected account.",response.status,
          acceptedPostLink(platform,postId,account.providerAccountId));
      return outcome("unverified","X could not confirm the post with this account and token.",response.status);
    }catch{return outcome("unverified","X's read-only post lookup could not be completed.");}
  }
  if(platform==="threads"){
    if(!/^\d+$/.test(postId))return outcome("unverified","Threads media receipt format is invalid.");
    if(!account.accessToken)return outcome("unverified","Threads read verification needs a valid access token.");
    try{
      const url="https://graph.threads.com/"+encodeURIComponent(postId)+"?fields=id,permalink,username";
      const response=await get(url,{
        method:"GET",redirect:"manual",cache:"no-store",signal:AbortSignal.timeout(8500),
        headers:{Authorization:"Bearer "+account.accessToken},
      });
      const data=await json(response);
      if(response.ok && data.id===postId){
        return outcome("provider_found","Threads API returned this published post.",response.status,
          validatedPermalink(data.permalink,"threads"),getString(data.username));
      }
      return outcome("unverified","Threads did not return a matching post.",response.status);
    }catch{return outcome("unverified","Threads read-only post lookup timed out or was unavailable.");}
  }
  if(platform==="youtube"){
    const link=acceptedPostLink("youtube",postId,account.providerAccountId);
    if(!link)return outcome("unverified","YouTube video receipt format is invalid.");
    if(!account.accessToken)return outcome("unverified","YouTube read verification needs a valid access token.",null,link);
    try{
      const url="https://www.googleapis.com/youtube/v3/videos?part=status,snippet&id="+encodeURIComponent(postId);
      const response=await get(url,{
        method:"GET",redirect:"manual",cache:"no-store",signal:AbortSignal.timeout(8500),
        headers:{Authorization:"Bearer "+account.accessToken},
      });
      const data=await json(response);
      const items=Array.isArray(data.items)?data.items as Array<Record<string,unknown>>:[];
      const video=items[0];
      const snippet=video?.snippet as Record<string,unknown>|undefined;
      const status=video?.status as Record<string,unknown>|undefined;
      if(response.ok && video?.id===postId && snippet?.channelId===account.providerAccountId){
        const privacy=getString(status?.privacyStatus);
        return outcome(privacy==="public"?"public_visible":"provider_found",
          privacy==="public"?"YouTube returned this video with public privacy status.":"YouTube returned this video ("+(privacy??"non-public")+").",
          response.status,link,getString(snippet?.channelTitle));
      }
      if(response.ok && !items.length){
        return outcome("not_found","YouTube did not find this video ID on the channel.",response.status,link);
      }
      return outcome("unverified","YouTube could not confirm video ownership for this channel.",response.status,link);
    }catch{return outcome("unverified","YouTube read-only video lookup timed out or was unavailable.",null,link);}
  }
  return outcome("unverified","A read-only visibility lookup is not yet available for this adapter.");
}
