import "server-only";

import { decryptSocialToken } from "./social-token-crypto";

type SocialAccount = {
  id: string;
  platform: string;
  provider_account_id: string;
  access_token_encrypted: string;
  metadata: Record<string, unknown> | null;
};

type Content = {
  title: string;
  caption: string;
  media_urls: string[];
};

export async function publishToSocialAccount(account: SocialAccount, content: Content) {
  const token = await decryptSocialToken(account.access_token_encrypted);
  const media = Array.isArray(content.media_urls) ? content.media_urls.filter(Boolean) : [];

  if (account.platform === "linkedin") {
    const author = typeof account.metadata?.authorUrn === "string"
      ? account.metadata.authorUrn
      : `urn:li:person:${account.provider_account_id}`;
    const response = await fetch("https://api.linkedin.com/rest/posts", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        "X-Restli-Protocol-Version": "2.0.0",
        "Linkedin-Version": process.env.LINKEDIN_API_VERSION || "202604",
      },
      body: JSON.stringify({
        author,
        commentary: content.caption,
        visibility: "PUBLIC",
        distribution: { feedDistribution: "MAIN_FEED", targetEntities: [], thirdPartyDistributionChannels: [] },
        lifecycleState: "PUBLISHED",
        isReshareDisabledByAuthor: false,
      }),
      cache: "no-store",
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(`LinkedIn publish failed (${response.status}).`);
    return { providerPostId: response.headers.get("x-restli-id"), response: data };
  }

  if (account.platform === "facebook") {
    const endpoint = `https://graph.facebook.com/v24.0/${encodeURIComponent(account.provider_account_id)}/feed`;
    const params = new URLSearchParams({ message: content.caption, access_token: token });
    if (media[0]) params.set("link", media[0]);
    const response = await fetch(endpoint, { method: "POST", body: params, cache: "no-store" });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || typeof data.id !== "string") throw new Error(`Facebook publish failed (${response.status}).`);
    return { providerPostId: data.id, response: data };
  }

  if (account.platform === "instagram") {
    if (!media[0]) throw new Error("Instagram publishing requires a publicly accessible image URL.");
    const createParams = new URLSearchParams({
      image_url: media[0],
      caption: content.caption,
      access_token: token,
    });
    const createResponse = await fetch(`https://graph.facebook.com/v24.0/${encodeURIComponent(account.provider_account_id)}/media`, {
      method: "POST",
      body: createParams,
      cache: "no-store",
    });
    const container = await createResponse.json().catch(() => ({}));
    if (!createResponse.ok || typeof container.id !== "string") throw new Error(`Instagram media creation failed (${createResponse.status}).`);

    const publishParams = new URLSearchParams({ creation_id: container.id, access_token: token });
    const publishResponse = await fetch(`https://graph.facebook.com/v24.0/${encodeURIComponent(account.provider_account_id)}/media_publish`, {
      method: "POST",
      body: publishParams,
      cache: "no-store",
    });
    const published = await publishResponse.json().catch(() => ({}));
    if (!publishResponse.ok || typeof published.id !== "string") throw new Error(`Instagram publish failed (${publishResponse.status}).`);
    return { providerPostId: published.id, response: published };
  }

  throw new Error(`Publishing is not implemented for ${account.platform}.`);
}
