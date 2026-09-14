import "server-only";

import { getValidSocialAccessToken, markSocialAccountError } from "./social-token-lifecycle";

type SocialAccount = { id: string; platform: string; provider_account_id: string; access_token_encrypted: string | null; refresh_token_encrypted?: string | null; token_expires_at?: string | null; refresh_token_expires_at?: string | null; metadata: Record<string, unknown> | null };
type Content = { title: string; caption: string; media_urls: string[] };

export async function publishToSocialAccount(account: SocialAccount, content: Content) {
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
    if (account.platform === "linkedin") {
      const author = typeof account.metadata?.authorUrn === "string" ? account.metadata.authorUrn : `urn:li:person:${account.provider_account_id}`;
      const response = await fetch("https://api.linkedin.com/rest/posts", { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", "X-Restli-Protocol-Version": "2.0.0", "Linkedin-Version": process.env.LINKEDIN_API_VERSION || "202604" }, body: JSON.stringify({ author, commentary: content.caption, visibility: "PUBLIC", distribution: { feedDistribution: "MAIN_FEED", targetEntities: [], thirdPartyDistributionChannels: [] }, lifecycleState: "PUBLISHED", isReshareDisabledByAuthor: false }), cache: "no-store" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(`LinkedIn publish failed (${response.status}).`);
      return { providerPostId: response.headers.get("x-restli-id"), response: data };
    }
    if (account.platform === "facebook") {
      const params = new URLSearchParams({ message: content.caption, access_token: token });
      if (media[0]) params.set("link", media[0]);
      const response = await fetch(`https://graph.facebook.com/v24.0/${encodeURIComponent(account.provider_account_id)}/feed`, { method: "POST", body: params, cache: "no-store" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || typeof data.id !== "string") throw new Error(`Facebook publish failed (${response.status}).`);
      return { providerPostId: data.id, response: data };
    }
    if (account.platform === "instagram") {
      if (!media[0]) throw new Error("Instagram publishing requires a publicly accessible image URL.");
      const createResponse = await fetch(`https://graph.facebook.com/v24.0/${encodeURIComponent(account.provider_account_id)}/media`, { method: "POST", body: new URLSearchParams({ image_url: media[0], caption: content.caption, access_token: token }), cache: "no-store" });
      const container = await createResponse.json().catch(() => ({}));
      if (!createResponse.ok || typeof container.id !== "string") throw new Error(`Instagram media creation failed (${createResponse.status}).`);
      const publishResponse = await fetch(`https://graph.facebook.com/v24.0/${encodeURIComponent(account.provider_account_id)}/media_publish`, { method: "POST", body: new URLSearchParams({ creation_id: container.id, access_token: token }), cache: "no-store" });
      const published = await publishResponse.json().catch(() => ({}));
      if (!publishResponse.ok || typeof published.id !== "string") throw new Error(`Instagram publish failed (${publishResponse.status}).`);
      return { providerPostId: published.id, response: published };
    }
    throw new Error(`Publishing is not implemented for ${account.platform}.`);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Publishing failed.";
    await markSocialAccountError(account.id, message, "error");
    throw error;
  }
}
