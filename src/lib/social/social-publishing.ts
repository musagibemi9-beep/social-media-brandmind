import "server-only";

import { getValidSocialAccessToken, markSocialAccountError } from "./social-token-lifecycle";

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
    },
  );

  const initialized = await initializeResponse.json().catch(() => ({}));
  if (!initializeResponse.ok) {
    throw new Error(`LinkedIn image initialization failed (${initializeResponse.status}).`);
  }

  const uploadUrl = initialized?.value?.uploadUrl;
  const imageUrn = initialized?.value?.image;
  if (typeof uploadUrl !== "string" || typeof imageUrn !== "string") {
    throw new Error("LinkedIn image initialization returned an invalid upload target.");
  }

  const sourceResponse = await fetch(mediaUrl, { cache: "no-store" });
  if (!sourceResponse.ok) {
    throw new Error(`Unable to fetch media for LinkedIn (${sourceResponse.status}).`);
  }

  const sourceType = sourceResponse.headers.get("content-type") || "image/jpeg";
  const imageBytes = await sourceResponse.arrayBuffer();

  const uploadResponse = await fetch(uploadUrl, {
    method: "PUT",
    headers: { "Content-Type": sourceType },
    body: imageBytes,
    cache: "no-store",
  });

  if (!uploadResponse.ok) {
    throw new Error(`LinkedIn image upload failed (${uploadResponse.status}).`);
  }

  return imageUrn;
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

  const postContent =
    media.length === 0
      ? undefined
      : media.length === 1
        ? {
            media: {
              id: await uploadLinkedInImage(token, author, media[0]),
              altText: content.title || "Image",
            },
          }
        : {
            multiImage: {
              images: await Promise.all(
                media.slice(0, 20).map(async (url) => ({
                  id: await uploadLinkedInImage(token, author, url),
                })),
              ),
              altText: content.title || "Images",
            },
          };

  const body = {
    author,
    commentary: content.caption,
    visibility: "PUBLIC",
    distribution: {
      feedDistribution: "MAIN_FEED",
      targetEntities: [],
      thirdPartyDistributionChannels: [],
    },
    ...(postContent ? { content: postContent } : {}),
    lifecycleState: "PUBLISHED",
    isReshareDisabledByAuthor: false,
  };

  const response = await fetch("https://api.linkedin.com/rest/posts", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...LINKEDIN_HEADERS,
    },
    body: JSON.stringify(body),
    cache: "no-store",
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(`LinkedIn publish failed (${response.status}).`);

  return { providerPostId: response.headers.get("x-restli-id"), response: data };
}

async function uploadXImage(token: string, mediaUrl: string) {
  const source = await fetch(mediaUrl, { cache: "no-store" });
  if (!source.ok) throw new Error(`Unable to fetch media for X (${source.status}).`);

  const bytes = Buffer.from(await source.arrayBuffer());
  const mediaType = source.headers.get("content-type")?.split(";")[0] || "image/jpeg";
  if (!["image/jpeg", "image/png", "image/gif"].includes(mediaType)) {
    throw new Error(`X image type is not supported: ${mediaType}.`);
  }
  if (bytes.byteLength > 5 * 1024 * 1024) {
    throw new Error("X images must be 5 MB or smaller.");
  }

  const endpoint = "https://api.x.com/2/media/upload";
  const init = new URLSearchParams({
    command: "INIT",
    total_bytes: String(bytes.byteLength),
    media_type: mediaType,
    media_category: "tweet_image",
  });

  const initResponse = await fetch(endpoint, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: init,
    cache: "no-store",
  });
  const initData = await initResponse.json().catch(() => ({}));
  if (!initResponse.ok || typeof initData?.data?.id !== "string") {
    throw new SocialPublishError(
      providerErrorMessage("X", "media initialize", initResponse.status, initData),
      initResponse.status,
      initData,
    );
  }

  const mediaId = initData.data.id as string;
  const chunkSize = 4 * 1024 * 1024;

  for (let offset = 0, segment = 0; offset < bytes.length; offset += chunkSize, segment += 1) {
    const chunk = bytes.subarray(offset, Math.min(offset + chunkSize, bytes.length));
    const form = new FormData();
    form.append("command", "APPEND");
    form.append("media_id", mediaId);
    form.append("segment_index", String(segment));
    form.append("media", new Blob([chunk]), "image");

    const appendResponse = await fetch(endpoint, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      body: form,
      cache: "no-store",
    });
    const appendData = await appendResponse.json().catch(() => ({}));
    if (!appendResponse.ok) {
      throw new SocialPublishError(
        providerErrorMessage("X", "media append", appendResponse.status, appendData),
        appendResponse.status,
        appendData,
      );
    }
  }

  const finalizeResponse = await fetch(endpoint, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: new URLSearchParams({ command: "FINALIZE", media_id: mediaId }),
    cache: "no-store",
  });
  const finalizeData = await finalizeResponse.json().catch(() => ({}));
  if (!finalizeResponse.ok || typeof finalizeData?.data?.id !== "string") {
    throw new SocialPublishError(
      providerErrorMessage("X", "media finalize", finalizeResponse.status, finalizeData),
      finalizeResponse.status,
      finalizeData,
    );
  }

  return mediaId;
}

async function publishX(token: string, content: Content) {
  const mediaIds = [];
  for (const mediaUrl of content.media_urls.slice(0, 4)) mediaIds.push(await uploadXImage(token, mediaUrl));
  const body = mediaIds.length > 0 ? { text: content.caption, media: { media_ids: mediaIds } } : { text: content.caption };
  const response = await fetch("https://api.x.com/2/tweets", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || typeof data?.data?.id !== "string") throw new SocialPublishError(`X publish failed (${response.status}).`, response.status, data);
  return { providerPostId: data.data.id, response: data };
}

async function publishFacebook(
  token: string,
  account: SocialAccount,
  content: Content,
  media: string[],
) {
  const base = `https://graph.facebook.com/${META_VERSION}`;
  const pageId = encodeURIComponent(account.provider_account_id);

  if (media.length === 0) {
    const response = await fetch(`${base}/${pageId}/feed`, {
      method: "POST",
      body: new URLSearchParams({
        message: content.caption,
        access_token: token,
      }),
      cache: "no-store",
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
      body: new URLSearchParams({
        url: media[0],
        caption: content.caption,
        access_token: token,
      }),
      cache: "no-store",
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
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || typeof data.id !== "string") {
      throw new SocialPublishError(providerErrorMessage("Facebook", "photo preparation", response.status, data), response.status, data);
    }
    photoIds.push(data.id);
  }

  const attachedMedia = photoIds.map((id) => JSON.stringify({ media_fbid: id }));
  const params = new URLSearchParams({
    message: content.caption,
    access_token: token,
  });
  attachedMedia.forEach((value) => params.append("attached_media", value));

  const response = await fetch(`${base}/${pageId}/feed`, {
    method: "POST",
    body: params,
    cache: "no-store",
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
) {
  const response = await fetch(
    `${graphBase}/${encodeURIComponent(accountId)}/media`,
    {
      method: "POST",
      body: new URLSearchParams({
        image_url: imageUrl,
        ...(caption ? { caption } : {}),
        access_token: token,
      }),
      cache: "no-store",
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
      { cache: "no-store" },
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

  if (media.length === 1) {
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
) {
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
    throw new Error(`Publishing is not implemented for ${account.platform}.`);
  } catch (error) {
    // Provider/content failures belong to the publishing target, not the account.
    // Token lifecycle failures are handled above and can invalidate the account.
    throw error;
  }
}
