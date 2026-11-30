import "server-only";

import { AsyncLocalStorage } from "node:async_hooks";
import { clampStepTimeoutMs } from "@/lib/publishing/execution-budget";
import { getValidSocialAccessToken, markSocialAccountError } from "./social-token-lifecycle";
import { getBlueskyOAuthClient } from "./bluesky-oauth";
import { inspectBlueskyText } from "./bluesky-text";
import { validatePublishingPreflight } from "./publishing-preflight";
import { enabledVideoPilot,isMp4Video,PILOT_VIDEO_MAX,facebookVideoParams,threadsVideoParams,linkedInVideoPost } from "./video-publishing-pilots";
import { isInstagramReelUrl, buildInstagramReelParams } from "./instagram-reels";
import { buildPinterestImagePin, isPinterestBoardId } from "./pinterest";
import { inspectMediaForPlatform, isTrustedMediaStorageUrl } from "@/lib/media/media-readiness";
import { isProviderAuthorizationRevokedError } from "@/lib/publishing/provider-error-guidance";
import {
  buildLinkedInPostPayload,buildXPostPayload,buildBlueskyPostRecord,
  buildFacebookSinglePhotoParams,buildFacebookMultiPhotoFeedParams,
  buildInstagramImageContainerParams,
} from "./provider-payloads";

type SocialAccount = {
  id: string;
  platform: string;
  provider_account_id: string;
  access_token_encrypted: string | null;
  refresh_token_encrypted?: string | null;
  token_expires_at?: string | null;
  refresh_token_expires_at?: string | null;
  metadata: Record<string, unknown> | null;
};

type Content = {
  title: string;
  caption: string;
  media_urls: string[];
};

export class SocialPublishError extends Error {
  status: number;
  providerResponse: unknown;

  constructor(message: string, status: number, providerResponse: unknown) {
    super(message);
    this.name = "SocialPublishError";
    this.status = status;
    this.providerResponse = providerResponse;
  }
}

const LINKEDIN_VERSION = process.env.LINKEDIN_API_VERSION || "202608";
const LINKEDIN_HEADERS = {
  "X-Restli-Protocol-Version": "2.0.0",
  "Linkedin-Version": LINKEDIN_VERSION,
};
const META_VERSION = process.env.META_GRAPH_API_VERSION || "v24.0";

const publishDeadlineStorage = new AsyncLocalStorage<number>();

function boundedTimeoutSignal(desiredMs: number): AbortSignal {
  const deadlineMs = publishDeadlineStorage.getStore();
  if (!deadlineMs) return AbortSignal.timeout(desiredMs);
  const bounded = clampStepTimeoutMs(desiredMs, deadlineMs, 1_500);
  return AbortSignal.timeout(bounded > 0 ? bounded : 1_500);
}

function validateBlueskyText(text: string) {
  const result = inspectBlueskyText(text);
  if (!result.valid) {
    throw new SocialPublishError(result.error ?? "Bluesky post is too long.", 400, {
      code: "BLUESKY_TEXT_TOO_LONG",
      graphemes: result.graphemes,
      bytes: result.bytes,
    });
  }
}

function providerErrorMessage(provider: string, action: string, status: number, data: unknown) {
  const record = data && typeof data === "object" ? data as Record<string, unknown> : {};
  const error = record.error && typeof record.error === "object" ? record.error as Record<string, unknown> : null;
  const message = typeof error?.message === "string" ? error.message : null;
  const code = typeof error?.code === "number" ? ` code=${error.code}` : "";
  const type = typeof error?.type === "string" ? ` type=${error.type}` : "";
  const trace = typeof error?.fbtrace_id === "string" ? ` trace=${error.fbtrace_id}` : "";
  return `${provider} ${action} failed (${status}).${message ? ` ${message}` : ""}${code}${type}${trace}`;
}

async function uploadLinkedInImage(token: string, owner: string, mediaUrl: string) {
  let sourceResponse: Response;
  try {
    sourceResponse = await fetch(mediaUrl, { cache: "no-store", signal: boundedTimeoutSignal(12000) });
  } catch (fetchError) {
    throw new SocialPublishError(
      `Unable to fetch media for LinkedIn before upload: ${fetchError instanceof Error ? fetchError.message : "timeout"}.`,
      400,
      { code: "MEDIA_FETCH_BEFORE_PUBLISH_FAILED", preSubmit: true },
    );
  }
  if (!sourceResponse.ok) {
    throw new SocialPublishError(
      `Unable to fetch media for LinkedIn (${sourceResponse.status}).`,
      400,
      { code: "MEDIA_FETCH_BEFORE_PUBLISH_FAILED", sourceStatus: sourceResponse.status, preSubmit: true },
    );
  }

  const rawSourceType = (sourceResponse.headers.get("content-type") || "").split(";")[0].toLowerCase().trim();
  const sourceType = rawSourceType && rawSourceType !== "application/octet-stream" && rawSourceType !== "binary/octet-stream"
    ? rawSourceType
    : "image/jpeg";
  if (!["image/jpeg", "image/jpg", "image/png", "image/gif"].includes(sourceType)) {
    await sourceResponse.body?.cancel().catch(() => undefined);
    throw new SocialPublishError(
      `LinkedIn media URL returned unsupported type (${rawSourceType || "unknown"}). Save the image in BrandMind Media Library before publishing.`,
      400,
      { code: "LINKEDIN_UNSUPPORTED_MEDIA_TYPE", contentType: rawSourceType, preSubmit: true },
    );
  }
  const imageBytes = await sourceResponse.arrayBuffer();
  if (imageBytes.byteLength === 0 || imageBytes.byteLength > 20 * 1024 * 1024) {
    throw new SocialPublishError(
      imageBytes.byteLength === 0
        ? "LinkedIn media file is empty."
        : "LinkedIn image exceeds the 20 MB limit.",
      400,
      { code: "LINKEDIN_MEDIA_SIZE_INVALID", byteLength: imageBytes.byteLength, preSubmit: true },
    );
  }

  const initializeResponse = await fetch(
    "https://api.linkedin.com/rest/images?action=initializeUpload",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        ...LINKEDIN_HEADERS,
      },
      body: JSON.stringify({ initializeUploadRequest: { owner } }),
      cache: "no-store",
      signal: boundedTimeoutSignal(15000),
    },
  );

  const initialized = await initializeResponse.json().catch(() => ({}));
  if (!initializeResponse.ok) {
    throw new SocialPublishError(
      `LinkedIn image initialization failed (${initializeResponse.status}).`,
      initializeResponse.status,
      initialized,
    );
  }

  const uploadUrl = initialized?.value?.uploadUrl;
  const imageUrn = initialized?.value?.image;
  if (typeof uploadUrl !== "string" || typeof imageUrn !== "string") {
    throw new SocialPublishError("LinkedIn image initialization returned an invalid upload target.", 502, initialized);
  }

  const uploadResponse = await fetch(uploadUrl, {
    method: "PUT",
    headers: { "Content-Type": sourceType === "image/jpg" ? "image/jpeg" : sourceType },
    body: imageBytes,
    cache: "no-store",
    signal: boundedTimeoutSignal(20000),
  });

  if (!uploadResponse.ok) {
    throw new SocialPublishError(`LinkedIn image upload failed (${uploadResponse.status}).`, uploadResponse.status, null);
  }

  return imageUrn;
}

async function createThreadsContainer(token: string, params: URLSearchParams, action: string) {
  const response = await fetch("https://graph.threads.com/me/threads", {
    method: "POST",
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/x-www-form-urlencoded" },
    body: params, cache: "no-store", signal: boundedTimeoutSignal(15000),
  });
  const result = await response.json().catch(() => ({})) as Record<string, unknown>;
  if (!response.ok || (typeof result.id !== "string" && typeof result.id !== "number")) {
    throw new SocialPublishError(providerErrorMessage("Threads", action, response.status, result), response.status, result);
  }
  return { id: String(result.id), response: result };
}

async function waitForThreadsContainer(token: string, creationId: string, phase: string) {
  for (let attempt = 0; attempt < 15; attempt += 1) {
    const url = new URL("https://graph.threads.com/" + encodeURIComponent(creationId));
    url.searchParams.set("fields", "status,error_message");
    const response = await fetch(url, {
      headers: { Authorization: "Bearer " + token }, cache: "no-store", signal: boundedTimeoutSignal(10000),
    });
    const result = await response.json().catch(() => ({})) as Record<string, unknown>;
    if (!response.ok) {
      throw new SocialPublishError(providerErrorMessage("Threads", phase + " status check", response.status, result), response.status, result);
    }
    if (result.status === "FINISHED") return;
    if (result.status === "PUBLISHED") {
      throw new SocialPublishError("Threads container has already been published. Check the account before making another attempt.", 409, {
        code: "THREADS_ALREADY_PUBLISHED", creationId,
      });
    }
    if (result.status === "ERROR" || result.status === "EXPIRED") {
      throw new SocialPublishError("Threads " + phase + " failed: " + String(result.error_message || result.status).slice(0,300), 422, {
        code: "THREADS_CONTAINER_ERROR", creationId, status: result.status,
      });
    }
    if (result.status !== "IN_PROGRESS") {
      throw new SocialPublishError("Threads returned an unexpected " + phase + " status.", 422, {
        code: "THREADS_CONTAINER_STATUS", creationId, status: result.status,
      });
    }
    if (attempt < 14) await new Promise((resolve) => setTimeout(resolve, 1700));
  }
  throw new SocialPublishError("Threads media is still processing. Publishing was not attempted. Check before retrying.", 422, {
    code: "THREADS_MEDIA_PROCESSING", creationId,
  });
}

async function publishThreadsContainer(token: string, creationId: string) {
  const response = await fetch("https://graph.threads.com/me/threads_publish", {
    method: "POST",
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ creation_id: creationId }), cache: "no-store", signal: boundedTimeoutSignal(15000),
  });
  const result = await response.json().catch(() => ({})) as Record<string, unknown>;
  if (!response.ok || (typeof result.id !== "string" && typeof result.id !== "number")) {
    throw new SocialPublishError(providerErrorMessage("Threads", "publishing container", response.status, result), response.status, result);
  }
  return { providerPostId: String(result.id), response: result };
}

async function publishPinterest(token: string, account: SocialAccount, content: Content, media: string[]) {
  if (process.env.PINTEREST_PUBLISHING_ENABLED !== "true") {
    throw new SocialPublishError("Pinterest publishing has not been certified.", 403,
      { code: "PINTEREST_PUBLISHING_NOT_CERTIFIED" });
  }
  const boardId = account.metadata?.pinterestBoardId;
  if (!isPinterestBoardId(boardId)) {
    throw new SocialPublishError("Select a Pinterest board in Social Accounts before publishing.", 400,
      { code: "PINTEREST_BOARD_REQUIRED" });
  }
  if (media.length !== 1) {
    throw new SocialPublishError("Pinterest image Pins require exactly one image.", 400,
      { code: "PINTEREST_SINGLE_IMAGE" });
  }
  const imageUrl = media[0];
  const storageOrigin = process.env.NEXT_PUBLIC_SUPABASE_URL ?? process.env.SUPABASE_URL;
  if (!isTrustedMediaStorageUrl(imageUrl, storageOrigin)) {
    throw new SocialPublishError("Upload the image to BrandMind's public Media Library first.", 400,
      { code: "PINTEREST_PUBLIC_MEDIA_REQUIRED" });
  }
  let payload: ReturnType<typeof buildPinterestImagePin>;
  try {
    payload = buildPinterestImagePin({
      boardId, title: content.title || "", description: content.caption || "", imageUrl,
    });
  } catch (error) {
    throw new SocialPublishError(error instanceof Error ? error.message : "Invalid Pinterest image Pin.", 400,
      { code: "PINTEREST_INVALID_PIN" });
  }
  const response = await fetch("https://api.pinterest.com/v5/pins", {
    method: "POST",
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: JSON.stringify(payload), cache: "no-store",
    signal: boundedTimeoutSignal(20000),
  });
  const result = await response.json().catch(() => ({})) as Record<string, unknown>;
  if (!response.ok || !isPinterestBoardId(result.id)) {
    throw new SocialPublishError("Pinterest did not confirm image Pin publication. Check the selected board before retrying.",
      response.ok ? 502 : response.status,
      { code: "PINTEREST_PUBLISH_UNCONFIRMED", status: response.status,
        providerCode: typeof result.code === "number" ? result.code : null });
  }
  return { providerPostId: result.id, response: { id: result.id, board_id: result.board_id,
    link: "https://www.pinterest.com/pin/" + result.id + "/" } };
}


async function pilotVideoBytes(url:string){
 const origin=process.env.NEXT_PUBLIC_SUPABASE_URL??process.env.SUPABASE_URL;
 if(!isMp4Video(url)||!isTrustedMediaStorageUrl(url,origin))throw new SocialPublishError("Use a saved MP4 video from BrandMind Media Library.",400,{code:"VIDEO_STORAGE_REQUIRED"});
 const response=await fetch(url,{cache:"no-store",redirect:"manual",signal:boundedTimeoutSignal(25000)});
 if(!response.ok)throw new SocialPublishError("Saved video is unavailable.",400,{code:"VIDEO_NOT_READABLE"});
 const size=Number(response.headers.get("content-length"));
 if(!Number.isSafeInteger(size)||size<=0||size>PILOT_VIDEO_MAX)throw new SocialPublishError("Video must have a known size below 64 MB.",400,{code:"VIDEO_TOO_LARGE"});
 if((response.headers.get("content-type")??"").split(";")[0]!=="video/mp4")throw new SocialPublishError("Only verified MP4 is allowed.",400,{code:"VIDEO_MIME"});
 const bytes=new Uint8Array(await response.arrayBuffer());
 if(bytes.byteLength!==size||bytes.byteLength<12||String.fromCharCode(...bytes.subarray(4,8))!=="ftyp")
  throw new SocialPublishError("MP4 file does not match its declared size or format.",400,{code:"VIDEO_BYTES_INVALID"});
 return bytes;
}
async function facebookVideo(token:string,account:SocialAccount,content:Content,url:string){
 if(!enabledVideoPilot("facebook"))throw new SocialPublishError("Facebook video pilot is disabled.",403,{code:"FACEBOOK_VIDEO_NOT_CERTIFIED"});
 const origin=process.env.NEXT_PUBLIC_SUPABASE_URL??process.env.SUPABASE_URL;
 if(!isTrustedMediaStorageUrl(url,origin))throw new SocialPublishError("Save the MP4 in BrandMind first.",400,{code:"FACEBOOK_VIDEO_STORAGE"});
 const response=await fetch(`https://graph-video.facebook.com/${META_VERSION}/${encodeURIComponent(account.provider_account_id)}/videos`,{
  method:"POST",body:facebookVideoParams(token,url,content.caption,content.title||"Video"),cache:"no-store",signal:boundedTimeoutSignal(30000),
 });
 const data=await response.json().catch(()=>({})) as {id?:unknown};
 if(!response.ok||typeof data.id!=="string")throw new SocialPublishError(providerErrorMessage("Facebook","Page video",response.status,data),response.status,data);
 return{providerPostId:data.id,response:{id:data.id,kind:"video",publicVisibilityVerified:false}};
}
async function linkedInVideo(token:string,account:SocialAccount,content:Content,url:string){
 if(!enabledVideoPilot("linkedin"))throw new SocialPublishError("LinkedIn video pilot is disabled.",403,{code:"LINKEDIN_VIDEO_NOT_CERTIFIED"});
 const author=typeof account.metadata?.authorUrn==="string"?account.metadata.authorUrn:`urn:li:person:${account.provider_account_id}`;
 const bytes=await pilotVideoBytes(url);
 const headers={Authorization:"Bearer "+token,"Content-Type":"application/json",...LINKEDIN_HEADERS};
 const init=await fetch("https://api.linkedin.com/rest/videos?action=initializeUpload",{method:"POST",headers,
  body:JSON.stringify({initializeUploadRequest:{owner:author,fileSizeBytes:bytes.byteLength,uploadCaptions:false,uploadThumbnail:false}}),
  cache:"no-store",signal:boundedTimeoutSignal(15000)});
 const result=await init.json().catch(()=>({})) as {value?:{video?:string;uploadToken?:string;uploadInstructions?:Array<{uploadUrl?:string;firstByte?:number;lastByte?:number}>}};
 const val=result.value;
 if(!init.ok||!val?.video?.startsWith("urn:li:video:")||!val.uploadInstructions?.length)throw new SocialPublishError("LinkedIn rejected video initialization.",init.status,{code:"LINKEDIN_VIDEO_INIT"});
 const parts:string[]=[];let offset=0;
 for(const part of val.uploadInstructions){
  const a=part.firstByte,b=part.lastByte,u=part.uploadUrl;
  if(typeof a!=="number"||typeof b!=="number"||a!==offset||b<a||b>=bytes.byteLength||!u)
    throw new SocialPublishError("LinkedIn returned an invalid video byte range.",502,{code:"LINKEDIN_VIDEO_RANGE"});
  const target=new URL(u);
  if(target.protocol!=="https:"||target.hostname!=="www.linkedin.com"||target.username||target.password)
    throw new SocialPublishError("LinkedIn returned an untrusted video host.",502,{code:"LINKEDIN_VIDEO_HOST"});
  const response=await fetch(target.toString(),{method:"PUT",body:bytes.subarray(a,b+1),
    headers:{"Content-Type":"application/octet-stream"},redirect:"manual",cache:"no-store",signal:boundedTimeoutSignal(35000)});
  const etag=response.headers.get("etag");
  if(!response.ok||!etag)throw new SocialPublishError("LinkedIn video part not confirmed.",response.status,{code:"LINKEDIN_VIDEO_PART"});
  parts.push(etag.replace(/^"|"$/g,""));offset=b+1;
 }
 if(offset!==bytes.byteLength)throw new SocialPublishError("LinkedIn video is incomplete.",409,{code:"LINKEDIN_VIDEO_INCOMPLETE"});
 const finalize=await fetch("https://api.linkedin.com/rest/videos?action=finalizeUpload",{method:"POST",headers,
  body:JSON.stringify({finalizeUploadRequest:{video:val.video,uploadToken:val.uploadToken??"",uploadedPartIds:parts}}),cache:"no-store",signal:boundedTimeoutSignal(15000)});
 if(!finalize.ok)throw new SocialPublishError("LinkedIn video finalize failed.",finalize.status,{code:"LINKEDIN_VIDEO_FINALIZE"});
 for(let i=0;i<10;i++){
  const check=await fetch("https://api.linkedin.com/rest/videos/"+encodeURIComponent(val.video),{
   headers:{Authorization:"Bearer "+token,...LINKEDIN_HEADERS},cache:"no-store",signal:boundedTimeoutSignal(10000)});
  const state=await check.json().catch(()=>({})) as {status?:string};
  if(!check.ok)throw new SocialPublishError("LinkedIn processing status unavailable.",check.status,{code:"LINKEDIN_VIDEO_STATUS"});
  if(state.status==="AVAILABLE")break;
  if(state.status==="PROCESSING_FAILED")throw new SocialPublishError("LinkedIn rejected video processing.",422,{code:"LINKEDIN_VIDEO_REJECTED"});
  if(i===9)throw new SocialPublishError("LinkedIn video is still processing; no post was created.",409,{code:"LINKEDIN_VIDEO_PENDING"});
  await new Promise(resolve=>setTimeout(resolve,1500));
 }
 const sent=await fetch("https://api.linkedin.com/rest/posts",{method:"POST",headers,
  body:JSON.stringify(linkedInVideoPost(author,content.caption,val.video,content.title||"Video")),
  cache:"no-store",signal:boundedTimeoutSignal(15000)});
 const id=sent.headers.get("x-restli-id");
 if(!sent.ok||!id)throw new SocialPublishError("LinkedIn did not confirm video publication.",sent.status,{code:"LINKEDIN_VIDEO_UNCONFIRMED"});
 return{providerPostId:id,response:{postId:id,videoUrn:val.video}};
}

async function publishThreads(token: string, content: Content, media: string[]) {
  if(media.length===1&&isMp4Video(media[0])){
    if(!enabledVideoPilot("threads"))throw new SocialPublishError("Threads video pilot is disabled.",403,{code:"THREADS_VIDEO_NOT_CERTIFIED"});
    const origin=process.env.NEXT_PUBLIC_SUPABASE_URL??process.env.SUPABASE_URL;
    if(!isTrustedMediaStorageUrl(media[0],origin))throw new SocialPublishError("Save video in BrandMind Media Library first.",400,{code:"THREADS_VIDEO_STORAGE"});
    const container=await createThreadsContainer(token,threadsVideoParams(media[0],content.caption,content.title||"Video"),"video container");
    await waitForThreadsContainer(token,container.id,"video");
    return publishThreadsContainer(token,container.id);
  }
  if (!media.length) {
    const textPost = await createThreadsContainer(
      token,
      new URLSearchParams({ media_type: "TEXT", text: content.caption, auto_publish_text: "true" }),
      "text publishing",
    );
    return { providerPostId: textPost.id, response: textPost.response };
  }

  if (media.length === 1) {
    const container = await createThreadsContainer(token,
      new URLSearchParams({
        media_type: "IMAGE", image_url: media[0], text: content.caption,
        alt_text: content.title || "Community capacity-building session",
      }),
      "image container creation");
    await waitForThreadsContainer(token, container.id, "image");
    return publishThreadsContainer(token, container.id);
  }

  // Threads requires each carousel image to have its own unpublished child container.
  // Never truncate a user-selected image batch or fall back to a text-only post.
  const children: string[] = [];
  for (const imageUrl of media) {
    const child = await createThreadsContainer(token,
      new URLSearchParams({
        media_type: "IMAGE", image_url: imageUrl, is_carousel_item: "true",
        alt_text: content.title || "Community capacity-building session",
      }),
      "carousel image creation");
    children.push(child.id);
  }
  // Wait for Meta to finish processing each image before creating the carousel.
  // Child creation success alone does not mean that the image is ready.
  await Promise.all(children.map((id) => waitForThreadsContainer(token, id, "carousel image")));
  const carousel = await createThreadsContainer(token,
    new URLSearchParams({
      media_type: "CAROUSEL", children: children.join(","), text: content.caption,
    }), "carousel container creation");
  await waitForThreadsContainer(token, carousel.id, "carousel");
  return publishThreadsContainer(token, carousel.id);
}

async function publishLinkedIn(
  token: string,
  account: SocialAccount,
  content: Content,
  media: string[],
) {
  const author =
    typeof account.metadata?.authorUrn === "string"
      ? account.metadata.authorUrn
      : `urn:li:person:${account.provider_account_id}`;

  if(author.startsWith("urn:li:organization:")&&(process.env.LINKEDIN_PAGE_PUBLISHING_ENABLED!=="true"||author!=="urn:li:organization:"+account.provider_account_id))throw new SocialPublishError("LinkedIn Page publishing unavailable.",403,{code:"LINKEDIN_PAGE_NOT_CERTIFIED"});
  if(media.length===1&&isMp4Video(media[0]))return linkedInVideo(token,account,content,media[0]);
  const imageUrns = await Promise.all(media.map(url => uploadLinkedInImage(token, author, url)));
  const body = buildLinkedInPostPayload({
    author, caption: content.caption, imageUrns, altText: content.title || "Image",
  });

  const response = await fetch("https://api.linkedin.com/rest/posts", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...LINKEDIN_HEADERS,
    },
    body: JSON.stringify(body),
    cache: "no-store",
    signal: boundedTimeoutSignal(15000),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new SocialPublishError(`LinkedIn publish failed (${response.status}).`, response.status, data);

  return { providerPostId: response.headers.get("x-restli-id"), response: data };
}

async function uploadXImage(token: string, mediaUrl: string) {
  let source: Response;
  try {
    source = await fetch(mediaUrl, { cache: "no-store", signal: boundedTimeoutSignal(12000) });
  } catch (fetchError) {
    throw new SocialPublishError(
      `Unable to fetch media for X before upload: ${fetchError instanceof Error ? fetchError.message : "timeout"}.`,
      400,
      { code: "MEDIA_FETCH_BEFORE_PUBLISH_FAILED", preSubmit: true },
    );
  }
  if (!source.ok) {
    throw new SocialPublishError(
      `Unable to fetch media for X (${source.status}).`,
      400,
      { code: "MEDIA_FETCH_BEFORE_PUBLISH_FAILED", sourceStatus: source.status, preSubmit: true },
    );
  }

  const rawMediaType = (source.headers.get("content-type") || "").split(";")[0].toLowerCase().trim();
  const mediaType = rawMediaType && rawMediaType !== "application/octet-stream" && rawMediaType !== "binary/octet-stream"
    ? (rawMediaType === "image/jpg" ? "image/jpeg" : rawMediaType)
    : "image/jpeg";
  if (!["image/jpeg", "image/png", "image/gif"].includes(mediaType)) {
    await source.body?.cancel().catch(() => undefined);
    throw new SocialPublishError(`X image type is not supported: ${rawMediaType || mediaType}.`, 400, { code: "X_UNSUPPORTED_MEDIA_TYPE", preSubmit: true });
  }
  const bytes = Buffer.from(await source.arrayBuffer());
  if (bytes.byteLength === 0 || bytes.byteLength > 5 * 1024 * 1024) {
    throw new SocialPublishError(bytes.byteLength === 0 ? "X media file is empty." : "X images must be 5 MB or smaller.", 400, { code: "X_MEDIA_SIZE_INVALID", preSubmit: true });
  }

  // X API v2 media upload: OAuth 2.0 User Context + media.write.
  // The v1.1 upload host is not used because it is not the correct
  // OAuth 2.0 path for current self-serve X API integrations.
  const form = new FormData();
  form.append("media", new Blob([bytes], { type: mediaType }), "brandmind-media");
  form.append("media_type", mediaType);
  form.append("media_category", "tweet_image");

  const response = await fetch("https://api.x.com/2/media/upload", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
    },
    body: form,
    cache: "no-store",
    signal: boundedTimeoutSignal(20000),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new SocialPublishError(
      providerErrorMessage("X", "image upload", response.status, data),
      response.status,
      data,
    );
  }

  const mediaId = typeof data?.data?.id === "string"
    ? data.data.id
    : typeof data?.id === "string"
      ? data.id
      : null;

  if (!mediaId) {
    throw new SocialPublishError(
      "X image upload returned no media ID.",
      response.status,
      data,
    );
  }

  return mediaId;
}

async function publishX(token: string, content: Content) {
  const mediaIds = [];
  for (const mediaUrl of content.media_urls.slice(0, 4)) mediaIds.push(await uploadXImage(token, mediaUrl));
  const body = buildXPostPayload(content.caption, mediaIds);
  const response = await fetch("https://api.x.com/2/tweets", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
    signal: boundedTimeoutSignal(15000),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || typeof data?.data?.id !== "string") throw new SocialPublishError(`X publish failed (${response.status}).`, response.status, data);
  return { providerPostId: data.data.id, response: data };
}

async function publishBluesky(account: SocialAccount, content: Content, media: string[]) {
  // Validate before uploading blobs so an invalid caption cannot create orphaned media.
  validateBlueskyText(content.caption);

  const preparedMedia: Array<{ mimeType: string; bytes: Uint8Array }> = [];
  for (const mediaUrl of media.slice(0, 4)) {
    let source: Response;
    try {
      source = await fetch(mediaUrl, { cache: "no-store", signal: boundedTimeoutSignal(12000) });
    } catch (fetchError) {
      throw new SocialPublishError(
        `Unable to fetch media for Bluesky before upload: ${fetchError instanceof Error ? fetchError.message : "timeout"}.`,
        400,
        { code: "MEDIA_FETCH_BEFORE_PUBLISH_FAILED", preSubmit: true },
      );
    }
    if (!source.ok) {
      throw new SocialPublishError(
        `Unable to fetch media for Bluesky (${source.status}).`,
        400,
        { code: "MEDIA_FETCH_BEFORE_PUBLISH_FAILED", sourceStatus: source.status, preSubmit: true },
      );
    }
    const rawMime = (source.headers.get("content-type") || "").split(";")[0].toLowerCase().trim();
    const mimeType = rawMime && rawMime !== "application/octet-stream" && rawMime !== "binary/octet-stream"
      ? (rawMime === "image/jpg" ? "image/jpeg" : rawMime)
      : "image/jpeg";
    if (!["image/jpeg", "image/png", "image/webp"].includes(mimeType)) {
      await source.body?.cancel().catch(() => undefined);
      throw new SocialPublishError(
        `Bluesky image type is not supported: ${rawMime || mimeType}. Save a JPG, PNG, or WebP in BrandMind Media Library.`,
        400,
        { code: "BLUESKY_UNSUPPORTED_MEDIA_TYPE", preSubmit: true },
      );
    }
    const bytes = new Uint8Array(await source.arrayBuffer());
    if (bytes.byteLength === 0 || bytes.byteLength > 2 * 1024 * 1024) {
      throw new SocialPublishError(
        bytes.byteLength === 0 ? "Bluesky media file is empty." : "Bluesky images must be 2 MB or smaller.",
        400,
        { code: "BLUESKY_MEDIA_SIZE_INVALID", preSubmit: true },
      );
    }
    preparedMedia.push({ mimeType, bytes });
  }

  // Bluesky OAuth sessions are DPoP-bound and must be used through the
  // ATProto OAuthSession/Agent rather than the generic bearer-token path.
  const oauthClient = await getBlueskyOAuthClient();
  const session = await oauthClient.restore(account.provider_account_id);
  const agent = new (await import("@atproto/api")).Agent(session);
  const embeds: Array<{ alt: string; image: unknown }> = [];
  for (const item of preparedMedia) {
    const uploadData = await agent.com.atproto.repo.uploadBlob(item.bytes, { encoding: item.mimeType });
    if (!uploadData.success || !uploadData.data.blob) {
      throw new SocialPublishError("Bluesky image upload failed.", 502, uploadData.data);
    }
    embeds.push({ alt: content.title || "Image", image: uploadData.data.blob });
  }
  const record = buildBlueskyPostRecord(content.caption, embeds, new Date().toISOString());
  const response = await agent.com.atproto.repo.createRecord({
    repo: account.provider_account_id,
    collection: "app.bsky.feed.post",
    record,
  });
  const data = response.data as unknown as Record<string, unknown>;
  if (typeof data.uri !== "string") {
    throw new SocialPublishError("Bluesky publish returned no post URI.", 502, data);
  }
  return { providerPostId: data.uri, response: data };
}


async function fetchTikTokVideo(mediaUrl: string) {
  const origin=process.env.NEXT_PUBLIC_SUPABASE_URL??process.env.SUPABASE_URL;
  if(!isTrustedMediaStorageUrl(mediaUrl,origin))throw new SocialPublishError("TikTok videos must be saved in BrandMind Media Library.",400,{code:"TIKTOK_VIDEO_STORAGE"});
  const response = await fetch(mediaUrl, { cache: "no-store",redirect:"manual",signal:boundedTimeoutSignal(30000) });
  const expected=Number(response.headers.get("content-length"));
  if(!Number.isSafeInteger(expected)||expected<=0||expected>PILOT_VIDEO_MAX)throw new SocialPublishError("TikTok pilot accepts at most 64 MB per video.",400,{code:"TIKTOK_VIDEO_LIMIT"});
  if (!response.ok) throw new SocialPublishError(`Unable to fetch video for TikTok (${response.status}).`, response.status, null);
  const contentType = response.headers.get("content-type")?.split(";")[0] || "video/mp4";
  if (!["video/mp4", "video/quicktime", "video/webm"].includes(contentType)) {
    throw new SocialPublishError(`TikTok video type is not supported: ${contentType}.`, 400, { contentType });
  }
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.byteLength === 0) throw new SocialPublishError("TikTok video is empty.", 400, null);
  if (bytes.byteLength!==expected) throw new SocialPublishError("TikTok video size does not match its declared size.",400,{code:"TIKTOK_SIZE_MISMATCH"});
  return { bytes, contentType };
}

/**
 * Conservative YouTube Data API upload pilot.
 *
 * The initial upload is intentionally PRIVATE. A provider receipt is not
 * proof of public visibility, Shorts classification or channel certification.
 * Uploads are disabled by default until an administrator explicitly enables
 * them after Google verification, quota checks and end-to-end testing.
 */
async function publishYouTubeShort(token: string, account: SocialAccount, content: Content) {
  if (process.env.YOUTUBE_PUBLISHING_ENABLED !== "true") {
    throw new SocialPublishError(
      "YouTube video uploads are pending Google app setup and provider testing.",
      403, { code: "YOUTUBE_UPLOADS_NOT_CERTIFIED" },
    );
  }
  // The authenticated Google channel must match the stored publishing target.
  // Refuse ambiguous Brand Account selections or revoked channel access.
  const channelResponse = await fetch("https://www.googleapis.com/youtube/v3/channels?part=id&mine=true", {
    headers: { Authorization: "Bearer " + token },
    cache: "no-store", signal: boundedTimeoutSignal(10000),
  });
  const channelData = await channelResponse.json().catch(() => ({})) as {
    items?: Array<{ id?: string }>;
  };
  if (!channelResponse.ok || !channelData.items?.some((item) => item.id === account.provider_account_id)) {
    throw new SocialPublishError("Google did not confirm the selected YouTube channel. Reconnect the correct channel before uploading.",
      403, { code: "YOUTUBE_CHANNEL_MISMATCH" });
  }
  const url = content.media_urls[0];
  if (!url || content.media_urls.length !== 1) {
    throw new SocialPublishError("YouTube requires exactly one video.", 400, { code: "YOUTUBE_SINGLE_VIDEO_REQUIRED" });
  }
  const trustedOrigin = process.env.NEXT_PUBLIC_SUPABASE_URL ?? process.env.SUPABASE_URL ?? null;
  if (!isTrustedMediaStorageUrl(url, trustedOrigin)) {
    throw new SocialPublishError("Upload the video through BrandMind first. YouTube cannot fetch arbitrary external URLs.", 400, {
      code: "YOUTUBE_STORAGE_REQUIRED",
    });
  }

  // Stream directly from trusted first-party storage, rather than buffering a
  // large video in serverless memory. Redirects are never followed.
  const source = await fetch(url, {
    cache: "no-store", redirect: "manual", signal: boundedTimeoutSignal(45000),
  });
  if (source.status !== 200 || !source.body) {
    await source.body?.cancel().catch(() => undefined);
    throw new SocialPublishError("The saved video could not be read from storage.", 400, {
      code: "YOUTUBE_MEDIA_UNAVAILABLE", status: source.status,
    });
  }
  const lengthText = source.headers.get("content-length") || "";
  const size = /^\d+$/.test(lengthText) ? Number(lengthText) : 0;
  const max = 64 * 1024 * 1024;
  const mime = (source.headers.get("content-type") ?? "").split(";")[0].toLowerCase().trim();
  if (!Number.isSafeInteger(size) || size <= 0 || size > max ||
      !["video/mp4", "video/webm", "video/quicktime"].includes(mime)) {
    await source.body.cancel().catch(() => undefined);
    throw new SocialPublishError(
      "YouTube pilot supports a saved MP4, WebM or MOV video with a confirmed size of at most 64 MB.",
      400, { code: "YOUTUBE_VIDEO_LIMIT", size, mime },
    );
  }

  const metadata = {
    snippet: {
      title: (content.title.trim() || "BrandMind video").slice(0, 100),
      description: content.caption.slice(0, 5000),
      categoryId: "22",
    },
    status: { privacyStatus: "private" },
  };
  const initUrl = "https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status";
  const init = await fetch(initUrl, {
    method: "POST",
    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json; charset=UTF-8",
      "X-Upload-Content-Type": mime,
      "X-Upload-Content-Length": String(size),
    },
    body: JSON.stringify(metadata),
    cache: "no-store",
    signal: boundedTimeoutSignal(12000),
  });
  if (!init.ok) {
    await source.body.cancel().catch(() => undefined);
    const body = await init.json().catch(() => ({})) as { error?: { message?: string } };
    throw new SocialPublishError(
      "YouTube upload could not be initialized: " + String(body.error?.message || init.status).slice(0,200),
      init.status, { code: "YOUTUBE_INIT_REJECTED" },
    );
  }
  const session = init.headers.get("location");
  let sessionUrl: URL;
  try {
    sessionUrl = new URL(session || "");
    if (sessionUrl.protocol !== "https:" ||
      !["www.googleapis.com", "upload.googleapis.com"].includes(sessionUrl.hostname) ||
      sessionUrl.username || sessionUrl.password) throw new Error("Untrusted upload location.");
  } catch {
    await source.body.cancel().catch(() => undefined);
    throw new SocialPublishError("YouTube returned an invalid resumable upload location.", 502, {
      code: "YOUTUBE_UPLOAD_LOCATION_INVALID",
    });
  }

  // Google may complete the video even if the connection drops. Treat every
  // transport failure or incomplete session as uncertain, never auto-retry.
  const upload = await fetch(sessionUrl.toString(), {
    method: "PUT",
    headers: { "Content-Type": mime, "Content-Length": String(size) },
    body: source.body,
    duplex: "half",
    redirect: "manual",
    cache: "no-store",
    signal: boundedTimeoutSignal(45000),
  } as RequestInit & { duplex: "half" });
  if (upload.status === 308) {
    throw new SocialPublishError("YouTube upload did not finish. Verify the channel before retrying.", 409, {
      code: "YOUTUBE_UPLOAD_INCOMPLETE",
    });
  }
  const response = await upload.json().catch(() => ({})) as { id?: unknown; error?: { message?: string } };
  if (!upload.ok || typeof response.id !== "string" || !response.id) {
    throw new SocialPublishError(
      "YouTube upload was not confirmed: " + String(response.error?.message || upload.status).slice(0,220),
      upload.ok ? 503 : upload.status, { code: "YOUTUBE_UPLOAD_NOT_CONFIRMED" },
    );
  }
  return {
    providerPostId: response.id,
    response: { id: response.id, privacyStatus: "private", publicVisibilityVerified: false,
      message: "YouTube accepted a PRIVATE upload. Manage public visibility in YouTube Studio. Shorts classification is not guaranteed." },
  };
}

async function publishTikTok(token: string, content: Content) {
  if(!enabledVideoPilot("tiktok"))throw new SocialPublishError("TikTok verification is pending.",403,{code:"TIKTOK_VIDEO_NOT_CERTIFIED"});
  const mediaUrl = content.media_urls.find(Boolean);
  if (!mediaUrl) throw new SocialPublishError("TikTok publishing requires a video.", 400, null);

  const creatorResponse = await fetch("https://open.tiktokapis.com/v2/post/publish/creator_info/query/", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json; charset=UTF-8",
    },
    body: "{}",
    cache: "no-store",
  });
  const creatorPayload = await creatorResponse.json().catch(() => ({})) as {
    error?: { code?: string; message?: string };
    data?: {
      privacy_level_options?: string[];
      max_video_post_duration_sec?: number;
      comment_disabled?: boolean;
      duet_disabled?: boolean;
      stitch_disabled?: boolean;
    };
  };
  if (!creatorResponse.ok || creatorPayload?.error?.code !== "ok" || !creatorPayload?.data) {
    throw new SocialPublishError(
      `TikTok creator info failed (${creatorResponse.status}). ${creatorPayload?.error?.message || "Unable to read creator settings."}`,
      creatorResponse.status,
      creatorPayload,
    );
  }

  const creator = creatorPayload.data as {
    privacy_level_options?: string[];
    max_video_post_duration_sec?: number;
    comment_disabled?: boolean;
    duet_disabled?: boolean;
    stitch_disabled?: boolean;
  };
  const privacyOptions = Array.isArray(creator.privacy_level_options) ? creator.privacy_level_options : [];
  const privacyLevel = privacyOptions.includes("PUBLIC_TO_EVERYONE")
    ? "PUBLIC_TO_EVERYONE"
    : privacyOptions[0];
  if (!privacyLevel) throw new SocialPublishError("TikTok returned no available privacy level.", 400, creatorPayload);

  const { bytes, contentType } = await fetchTikTokVideo(mediaUrl);
  // One <=64 MB chunk: declared chunk count matches transmitted chunks.
  const chunkSize = bytes.byteLength;
  const totalChunkCount = 1;

  const initResponse = await fetch("https://open.tiktokapis.com/v2/post/publish/video/init/", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json; charset=UTF-8",
    },
    body: JSON.stringify({
      post_info: {
        title: content.caption.slice(0, 2200),
        privacy_level: privacyLevel,
        disable_duet: Boolean(creator.duet_disabled),
        disable_comment: Boolean(creator.comment_disabled),
        disable_stitch: Boolean(creator.stitch_disabled),
        brand_content_toggle: false,
        brand_organic_toggle: false,
        is_aigc: false,
      },
      source_info: {
        source: "FILE_UPLOAD",
        video_size: bytes.byteLength,
        chunk_size: chunkSize,
        total_chunk_count: totalChunkCount,
      },
    }),
    cache: "no-store",
  });
  const initPayload = await initResponse.json().catch(() => ({})) as {
    error?: { code?: string; message?: string };
    data?: { publish_id?: string; upload_url?: string };
  };
  if (!initResponse.ok || initPayload?.error?.code !== "ok" || typeof initPayload?.data?.publish_id !== "string" || typeof initPayload?.data?.upload_url !== "string") {
    throw new SocialPublishError(
      `TikTok video initialization failed (${initResponse.status}). ${initPayload?.error?.message || "Unable to initialize upload."}`,
      initResponse.status,
      initPayload,
    );
  }

  const { publish_id: publishId, upload_url: uploadUrl } = initPayload.data as { publish_id: string; upload_url: string };

  for (let offset = 0; offset < bytes.byteLength; offset += chunkSize) {
    const end = Math.min(offset + chunkSize, bytes.byteLength);
    const chunk = bytes.subarray(offset, end);
    const uploadResponse = await fetch(uploadUrl, {
      method: "PUT",
      headers: {
        "Content-Type": contentType,
        "Content-Length": String(chunk.byteLength),
        "Content-Range": `bytes ${offset}-${end - 1}/${bytes.byteLength}`,
      },
      body: chunk,
      cache: "no-store",
    });
    if (!uploadResponse.ok) {
      const uploadError = await uploadResponse.text().catch(() => "");
      throw new SocialPublishError(
        `TikTok video upload failed (${uploadResponse.status}). ${uploadError.slice(0, 500)}`,
        uploadResponse.status,
        uploadError,
      );
    }
  }

  for (let attempt = 0; attempt < 15; attempt += 1) {
    const statusResponse = await fetch("https://open.tiktokapis.com/v2/post/publish/status/fetch/", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + token,
        "Content-Type": "application/json; charset=UTF-8",
      },
      body: JSON.stringify({ publish_id: publishId }),
      cache: "no-store",
    });
    const statusPayload = await statusResponse.json().catch(() => ({})) as {
      error?: { code?: string; message?: string };
      data?: { status?: string; publicaly_available_post_id?: unknown[]; fail_reason?: string };
    };
    if (!statusResponse.ok || statusPayload?.error?.code !== "ok") {
      throw new SocialPublishError(
        `TikTok publish status failed (${statusResponse.status}). ${statusPayload?.error?.message || "Unable to read publish status."}`,
        statusResponse.status,
        statusPayload,
      );
    }

    const status = statusPayload?.data?.status;
    if (status === "PUBLISH_COMPLETE") {
      const postId = Array.isArray(statusPayload?.data?.publicaly_available_post_id)
        ? statusPayload.data.publicaly_available_post_id[0]
        : null;
      return { providerPostId: postId ? String(postId) : publishId, response: statusPayload };
    }
    if (status === "FAILED") {
      throw new SocialPublishError(
        `TikTok publish failed: ${statusPayload?.data?.fail_reason || "unknown failure"}`,
        400,
        statusPayload,
      );
    }

    await new Promise((resolve) => setTimeout(resolve, 2000));
  }

  throw new SocialPublishError("TikTok video is still processing. Check the native publish status before retrying.",409,{code:"TIKTOK_PUBLISH_UNCONFIRMED",publishId});
}

async function publishFacebook(
  token: string,
  account: SocialAccount,
  content: Content,
  media: string[],
) {
  const base = `https://graph.facebook.com/${META_VERSION}`;
  const pageId = encodeURIComponent(account.provider_account_id);

  if(media.length===1&&isMp4Video(media[0]))return facebookVideo(token,account,content,media[0]);
  if (media.length === 0) {
    const response = await fetch(`${base}/${pageId}/feed`, {
      method: "POST",
      body: new URLSearchParams({
        message: content.caption,
        access_token: token,
      }),
      cache: "no-store",
      signal: boundedTimeoutSignal(15000),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || typeof data.id !== "string") {
      throw new SocialPublishError(providerErrorMessage("Facebook", "text publish", response.status, data), response.status, data);
    }
    return { providerPostId: data.id, response: data };
  }

  if (media.length === 1) {
    const response = await fetch(`${base}/${pageId}/photos`, {
      method: "POST",
      body: buildFacebookSinglePhotoParams(token, media[0], content.caption),
      cache: "no-store",
      signal: boundedTimeoutSignal(20000),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || typeof data.id !== "string") {
      throw new SocialPublishError(providerErrorMessage("Facebook", "photo publish", response.status, data), response.status, data);
    }
    return { providerPostId: data.post_id || data.id, response: data };
  }

  const photoIds: string[] = [];
  for (const mediaUrl of media) {
    const response = await fetch(`${base}/${pageId}/photos`, {
      method: "POST",
      body: new URLSearchParams({
        url: mediaUrl,
        published: "false",
        access_token: token,
      }),
      cache: "no-store",
      signal: boundedTimeoutSignal(15000),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || typeof data.id !== "string") {
      throw new SocialPublishError(providerErrorMessage("Facebook", "photo preparation", response.status, data), response.status, data);
    }
    photoIds.push(data.id);
  }

  const params = buildFacebookMultiPhotoFeedParams(token, content.caption, photoIds);

  const response = await fetch(`${base}/${pageId}/feed`, {
    method: "POST",
    body: params,
    cache: "no-store",
    signal: boundedTimeoutSignal(15000),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || typeof data.id !== "string") {
    throw new SocialPublishError(providerErrorMessage("Facebook", "multi-photo publish", response.status, data), response.status, data);
  }

  return { providerPostId: data.id, response: data };
}

async function createInstagramImageContainer(
  token: string,
  accountId: string,
  imageUrl: string,
  caption: string | undefined,
  graphBase: string,
  isCarouselItem = false,
) {
  const response = await fetch(
    `${graphBase}/${encodeURIComponent(accountId)}/media`,
    {
      method: "POST",
      body: buildInstagramImageContainerParams({
        imageUrl, caption, token, isCarouselItem,
      }),
      cache: "no-store",
      signal: boundedTimeoutSignal(15000),
    },
  );
  const data = await response.json().catch(() => ({}));
  if (!response.ok || typeof data.id !== "string") {
    throw new SocialPublishError(
      providerErrorMessage("Instagram", "image container", response.status, data),
      response.status,
      data,
    );
  }
  return data.id as string;
}


async function waitForInstagramContainer(
  token: string,
  creationId: string,
  graphBase: string,
) {
  const endpoint = `${graphBase}/${encodeURIComponent(creationId)}`;

  for (let attempt = 0; attempt < 15; attempt += 1) {
    const response = await fetch(
      `${endpoint}?fields=status_code,status&access_token=${encodeURIComponent(token)}`,
      { cache: "no-store", signal: boundedTimeoutSignal(10000) },
    );
    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new SocialPublishError(
        providerErrorMessage("Instagram", "container status check", response.status, data),
        response.status,
        data,
      );
    }

    const statusCode = typeof data?.status_code === "string" ? data.status_code : null;
    if (statusCode === "FINISHED") return;
    if (statusCode === "ERROR" || statusCode === "EXPIRED") {
      throw new SocialPublishError(
        providerErrorMessage("Instagram", "container processing", 400, data),
        400,
        data,
      );
    }

    await new Promise((resolve) => setTimeout(resolve, 2000));
  }

  throw new SocialPublishError(
    "Instagram media container is still processing after 30 seconds.",
    408,
    { creationId },
  );
}

async function publishInstagram(
  token: string,
  account: SocialAccount,
  content: Content,
  media: string[],
) {
  if (media.length === 0) {
    throw new Error("Instagram publishing requires at least one image.");
  }

  const accountId = account.provider_account_id;
  const directInstagram = account.metadata?.connectionMethod === "instagram_login";
  const graphBase = directInstagram ? "https://graph.instagram.com/" + META_VERSION : "https://graph.facebook.com/" + META_VERSION;
  let creationId: string;

  if (media.length === 1 && isInstagramReelUrl(media[0])) {
    // Explicitly opt in after Meta approval and tested private/test-account
    // publishing. Never interpret a video as a regular feed image.
    if (process.env.INSTAGRAM_REELS_PUBLISHING_ENABLED !== "true") {
      throw new SocialPublishError("Instagram Reels publishing is not certified.",403,
        {code:"INSTAGRAM_REELS_NOT_CERTIFIED"});
    }
    const origin = process.env.NEXT_PUBLIC_SUPABASE_URL ?? process.env.SUPABASE_URL;
    if (!isTrustedMediaStorageUrl(media[0], origin)) {
      throw new SocialPublishError("Upload the Reel MP4 into BrandMind media storage first.",400,
        {code:"INSTAGRAM_REEL_STORAGE_REQUIRED"});
    }
    const response = await fetch(`${graphBase}/${encodeURIComponent(accountId)}/media`,{
      method:"POST",body:buildInstagramReelParams(token,media[0],content.caption),
      cache:"no-store",signal:boundedTimeoutSignal(20000)
    });
    const data=await response.json().catch(()=>({})) as {id?:unknown};
    if(!response.ok || typeof data.id!=="string" || !data.id){
      throw new SocialPublishError(providerErrorMessage("Instagram","Reel container",response.status,data),
        response.status,data);
    }
    creationId=data.id;
  } else if (media.length === 1) {
    creationId = await createInstagramImageContainer(
      token,
      accountId,
      media[0],
      content.caption,
      graphBase,
    );
  } else {
    const children = [];
    for (const imageUrl of media.slice(0, 10)) {
      const childId = await createInstagramImageContainer(
        token,
        accountId,
        imageUrl,
        undefined,
        graphBase,
        true,
      );
      children.push(childId);
    }

    const carouselResponse = await fetch(
      `${graphBase}/${encodeURIComponent(accountId)}/media`,
      {
        method: "POST",
        body: new URLSearchParams({
          media_type: "CAROUSEL",
          children: children.join(","),
          caption: content.caption,
          access_token: token,
        }),
        cache: "no-store",
        signal: boundedTimeoutSignal(15000),
      },
    );
    const carousel = await carouselResponse.json().catch(() => ({}));
    if (!carouselResponse.ok || typeof carousel.id !== "string") {
      throw new SocialPublishError(
        providerErrorMessage("Instagram", "carousel creation", carouselResponse.status, carousel),
        carouselResponse.status,
        carousel,
      );
    }
    creationId = carousel.id;
  }

  await waitForInstagramContainer(token, creationId, graphBase);

  const publishResponse = await fetch(
    `${graphBase}/${encodeURIComponent(accountId)}/media_publish`,
    {
      method: "POST",
      body: new URLSearchParams({
        creation_id: creationId,
        access_token: token,
      }),
      cache: "no-store",
      signal: boundedTimeoutSignal(15000),
    },
  );
  const published = await publishResponse.json().catch(() => ({}));
  if (!publishResponse.ok || typeof published.id !== "string") {
    throw new SocialPublishError(
      providerErrorMessage("Instagram", "publish", publishResponse.status, published),
      publishResponse.status,
      published,
    );
  }

  return { providerPostId: published.id, response: published };
}

export async function publishToSocialAccount(
  account: SocialAccount,
  content: Content,
  options?: { deadlineMs?: number },
) {
  const deadlineMs = options?.deadlineMs;
  if (deadlineMs && clampStepTimeoutMs(4_000, deadlineMs, 4_000) === 0) {
    throw new SocialPublishError(
      "Insufficient execution time remained before dispatching this destination.",
      504,
      { code: "EXECUTION_DEADLINE_EXCEEDED", preSubmit: true },
    );
  }

  return await publishDeadlineStorage.run(deadlineMs ?? 0, async () => {
    // Last-line guard for cron jobs, retry flows, and content edited after
    // scheduling. Invalid content must never disconnect the social account.
    const check = validatePublishingPreflight({
      platform: account.platform,
      caption: content.caption,
      mediaUrls: Array.isArray(content.media_urls) ? content.media_urls : [],
    });
    if (!check.valid) throw new SocialPublishError(check.message, 400, { code: check.code });

    // Before any provider token refresh or upload, inspect bounded first-party
    // storage bytes. A confirmed broken/unusable file is a deterministic 400.
    // External URLs remain explicitly unverified (not falsely certified).
    const readiness = await inspectMediaForPlatform({
      platform: account.platform,
      mediaUrls: Array.isArray(content.media_urls) ? content.media_urls.filter(Boolean) : [],
    });
    const blockedMedia = readiness.items.find((item) => item.status === "blocked");
    if (blockedMedia) {
      throw new SocialPublishError(
        "Media readiness check failed: " + blockedMedia.message,
        400, { code: blockedMedia.code },
      );
    }

    if (deadlineMs && clampStepTimeoutMs(4_000, deadlineMs, 4_000) === 0) {
      throw new SocialPublishError(
        "Execution deadline reached before starting provider authentication.",
        504,
        { code: "EXECUTION_DEADLINE_EXCEEDED", preSubmit: true },
      );
    }

    if (account.platform === "bluesky") {
      // Content errors (including Bluesky's 300-character limit), media errors,
      // and temporary provider failures affect the publishing target, NOT the
      // account's OAuth connection. Never disconnect an account for a bad post.
      return await publishBluesky(account, content, Array.isArray(content.media_urls) ? content.media_urls.filter(Boolean) : []);
    }

    let token: string;
    try {
      token = await getValidSocialAccessToken(account);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Social authorization failed.";
      await markSocialAccountError(account.id, message, "expired");
      throw error;
    }

    const media = Array.isArray(content.media_urls) ? content.media_urls.filter(Boolean) : [];

    try {
      if (account.platform === "x") return await publishX(token, content);
      if (account.platform === "linkedin") {
        return await publishLinkedIn(token, account, content, media);
      }
      if (account.platform === "facebook") {
        return await publishFacebook(token, account, content, media);
      }
      if (account.platform === "instagram") {
        return await publishInstagram(token, account, content, media);
      }
      if (account.platform === "pinterest") return await publishPinterest(token, account, content, media);
      if (account.platform === "youtube") return await publishYouTubeShort(token, account, content);
      if (account.platform === "tiktok") return await publishTikTok(token, content);
      if (account.platform === "threads") return await publishThreads(token, content, media);
      throw new Error(`Publishing is not implemented for ${account.platform}.`);
    } catch (error) {
      // Only mark the social account expired when the provider explicitly reports
      // revoked OAuth tokens or missing channel/Page permissions. Never mark an
      // account disconnected on content, media, rate-limit, or billing errors.
      if (
        error instanceof SocialPublishError &&
        isProviderAuthorizationRevokedError(account.platform, error.status, error.providerResponse, error.message)
      ) {
        await markSocialAccountError(account.id, error.message.slice(0, 500), "expired").catch(() => undefined);
      }
      throw error;
    }
  });
}
