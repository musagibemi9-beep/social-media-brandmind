import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import { decryptSocialToken, encryptSocialToken } from "./social-token-crypto";
import { getProviderConfig, getInstagramDirectProviderConfig } from "./social-oauth";
import { pinterestBasicAuthorization } from "./pinterest";

const REFRESH_WINDOW_MS = 10 * 60 * 1000;
// Refresh long-lived Threads tokens before their final days. Meta permits
// refresh for tokens at least 24 hours old and not yet expired.
const THREADS_REFRESH_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

export async function getValidSocialAccessToken(account: {
  id: string; platform: string; access_token_encrypted: string | null; refresh_token_encrypted?: string | null;
  token_expires_at?: string | null; refresh_token_expires_at?: string | null; metadata?: Record<string, unknown> | null;
}) {
  if (!account.access_token_encrypted) throw new Error("Social account has no access token.");
  const now = Date.now();
  const refreshWindowMs = account.platform === "threads" ? THREADS_REFRESH_WINDOW_MS : REFRESH_WINDOW_MS;
  if (!account.token_expires_at || new Date(account.token_expires_at).getTime() > now + refreshWindowMs) return decryptSocialToken(account.access_token_encrypted);

  if (account.platform === "threads") {
    const accessToken = await decryptSocialToken(account.access_token_encrypted);
    const url = new URL("https://graph.threads.com/refresh_access_token");
    url.searchParams.set("grant_type", "th_refresh_token");
    url.searchParams.set("access_token", accessToken);
    const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(15000) });
    const data = await response.json().catch(() => ({})) as Record<string, unknown>;
    if (!response.ok || typeof data.access_token !== "string")
      throw new Error("Threads authorization refresh failed. Reconnect the account.");
    const tokenExpiresAt = typeof data.expires_in === "number"
      ? new Date(Date.now() + data.expires_in * 1000).toISOString() : null;
    const admin = createAdminClient();
    const { error } = await admin.from("social_accounts").update({
      access_token_encrypted: await encryptSocialToken(data.access_token),
      token_expires_at: tokenExpiresAt,
      status: "connected", last_error: null, updated_at: new Date().toISOString(),
    }).eq("id", account.id);
    if (error) throw new Error("Unable to persist refreshed Threads token.");
    return data.access_token;
  }

  if (account.platform === "instagram" && account.metadata?.connectionMethod === "instagram_login") {
    const config = getInstagramDirectProviderConfig();
    if (!config.clientSecret) throw new Error("Direct Instagram Login is not configured.");
    const accessToken = await decryptSocialToken(account.access_token_encrypted);
    const url = new URL("https://graph.instagram.com/refresh_access_token");
    url.searchParams.set("grant_type", "ig_refresh_token");
    url.searchParams.set("access_token", accessToken);
    const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(15000) });
    const data = await response.json() as Record<string, unknown>;
    if (!response.ok || typeof data.access_token !== "string") throw new Error("Instagram authorization refresh failed. Reconnect the account.");
    const supabase = createAdminClient();
    const tokenExpiresAt = typeof data.expires_in === "number" ? new Date(Date.now() + data.expires_in * 1000).toISOString() : null;
    await supabase.from("social_accounts").update({
      access_token_encrypted: await encryptSocialToken(data.access_token),
      token_expires_at: tokenExpiresAt,
      status: "connected",
      last_error: null,
      updated_at: new Date().toISOString(),
    }).eq("id", account.id);
    return data.access_token;
  }

  if (account.platform === "bluesky" && account.refresh_token_encrypted) {
    const service = typeof account.metadata?.service === "string" ? account.metadata.service : "https://bsky.social";
    const refreshToken = await decryptSocialToken(account.refresh_token_encrypted);
    const response = await fetch(service + "/xrpc/com.atproto.server.refreshSession", { method: "POST", headers: { Authorization: "Bearer " + refreshToken }, cache: "no-store", signal: AbortSignal.timeout(15000) });
    const data = await response.json().catch(() => ({})) as Record<string, unknown>;
    if (!response.ok || typeof data.accessJwt !== "string") throw new Error("Bluesky authorization refresh failed. Reconnect the account.");
    const supabase = createAdminClient();
    await supabase.from("social_accounts").update({
      access_token_encrypted: await encryptSocialToken(data.accessJwt),
      refresh_token_encrypted: typeof data.refreshJwt === "string" ? await encryptSocialToken(data.refreshJwt) : account.refresh_token_encrypted,
      status: "connected",
      last_error: null,
      updated_at: new Date().toISOString(),
    }).eq("id", account.id);
    return data.accessJwt;
  }

  if (account.platform === "tiktok" && account.refresh_token_encrypted) {
    const clientKey = process.env.TIKTOK_CLIENT_KEY;
    const clientSecret = process.env.TIKTOK_CLIENT_SECRET;
    if (!clientKey || !clientSecret) throw new Error("TikTok OAuth is not configured.");
    const refreshToken = await decryptSocialToken(account.refresh_token_encrypted);
    const response = await fetch("https://open.tiktokapis.com/v2/oauth/token/", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_key: clientKey,
        client_secret: clientSecret,
        grant_type: "refresh_token",
        refresh_token: refreshToken,
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    });
    const data = await response.json().catch(() => ({})) as Record<string, unknown>;
    if (!response.ok || typeof data.access_token !== "string") {
      throw new Error("TikTok authorization refresh failed. Reconnect the account.");
    }
    const supabase = createAdminClient();
    const tokenExpiresAt = typeof data.expires_in === "number"
      ? new Date(Date.now() + data.expires_in * 1000).toISOString()
      : null;
    const refreshTokenExpiresAt = typeof data.refresh_expires_in === "number"
      ? new Date(Date.now() + data.refresh_expires_in * 1000).toISOString()
      : account.refresh_token_expires_at ?? null;
    const nextRefreshToken = typeof data.refresh_token === "string" ? data.refresh_token : refreshToken;
    await supabase.from("social_accounts").update({
      access_token_encrypted: await encryptSocialToken(data.access_token),
      refresh_token_encrypted: await encryptSocialToken(nextRefreshToken),
      token_expires_at: tokenExpiresAt,
      refresh_token_expires_at: refreshTokenExpiresAt,
      status: "connected",
      last_error: null,
      updated_at: new Date().toISOString(),
    }).eq("id", account.id);
    return data.access_token;
  }

  if (account.platform === "pinterest") {
    if (!account.refresh_token_encrypted) {
      throw new Error("Pinterest refresh authorization is missing. Reconnect the account.");
    }
    if (account.refresh_token_expires_at &&
        new Date(account.refresh_token_expires_at).getTime() <= now) {
      throw new Error("Pinterest refresh token expired. Reconnect the account.");
    }
    const config = getProviderConfig("pinterest");
    if (!config.clientId || !config.clientSecret || !config.tokenUrl) {
      throw new Error("Pinterest OAuth credentials are not configured.");
    }
    const refreshToken = await decryptSocialToken(account.refresh_token_encrypted);
    const response = await fetch(config.tokenUrl, {
      method: "POST",
      headers: {
        "content-type": "application/x-www-form-urlencoded",
        Authorization: pinterestBasicAuthorization(config.clientId, config.clientSecret),
      },
      body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: refreshToken }),
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    });
    const data = await response.json().catch(() => ({})) as Record<string, unknown>;
    if (!response.ok || typeof data.access_token !== "string") {
      throw new Error("Pinterest authorization refresh failed. Reconnect the account.");
    }
    const nextRefreshToken = typeof data.refresh_token === "string" ? data.refresh_token : refreshToken;
    const tokenExpiresAt = typeof data.expires_in === "number"
      ? new Date(Date.now() + data.expires_in * 1000).toISOString() : null;
    const refreshTokenExpiresAt = typeof data.refresh_token_expires_in === "number"
      ? new Date(Date.now() + data.refresh_token_expires_in * 1000).toISOString()
      : account.refresh_token_expires_at ?? null;
    const admin = createAdminClient();
    const { error } = await admin.from("social_accounts").update({
      access_token_encrypted: await encryptSocialToken(data.access_token),
      refresh_token_encrypted: await encryptSocialToken(nextRefreshToken),
      token_expires_at: tokenExpiresAt,
      refresh_token_expires_at: refreshTokenExpiresAt,
      status: "connected", last_error: null, updated_at: new Date().toISOString(),
    }).eq("id", account.id).eq("platform", "pinterest");
    if (error) throw new Error("Could not save refreshed Pinterest authorization.");
    return data.access_token;
  }

  if (account.platform === "google_business") {
    if (!account.refresh_token_encrypted) throw new Error("Google Business refresh permission missing. Reconnect the location.");
    const config = getProviderConfig("google_business");
    if (!config.clientId || !config.clientSecret || !config.tokenUrl) throw new Error("Google Business OAuth is not configured.");
    const refreshToken = await decryptSocialToken(account.refresh_token_encrypted);
    const response = await fetch(config.tokenUrl, {
      method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({client_id:config.clientId,client_secret:config.clientSecret,grant_type:"refresh_token",refresh_token:refreshToken}),
      cache:"no-store",signal:AbortSignal.timeout(15000)
    });
    const data=await response.json().catch(()=>({})) as Record<string,unknown>;
    if(!response.ok||typeof data.access_token!=="string")throw new Error("Google Business authorization expired. Reconnect the business location.");
    const admin=createAdminClient();
    const {error}=await admin.from("social_accounts").update({
      access_token_encrypted:await encryptSocialToken(data.access_token),
      token_expires_at:typeof data.expires_in==="number"?new Date(Date.now()+data.expires_in*1000).toISOString():null,
      status:"connected",last_error:null,updated_at:new Date().toISOString()
    }).eq("id",account.id);
    if(error)throw new Error("Unable to save refreshed Google Business authorization.");
    return data.access_token;
  }

  if (account.platform === "youtube") {
    if (!account.refresh_token_encrypted) throw new Error("YouTube refresh permission is missing. Reconnect the channel.");
    const config = getProviderConfig("youtube");
    if (!config.clientId || !config.clientSecret || !config.tokenUrl) throw new Error("YouTube OAuth is not configured.");
    const refreshToken = await decryptSocialToken(account.refresh_token_encrypted);
    const response = await fetch(config.tokenUrl, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: config.clientId, client_secret: config.clientSecret,
        grant_type: "refresh_token", refresh_token: refreshToken,
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    });
    const data = await response.json().catch(() => ({})) as Record<string, unknown>;
    if (!response.ok || typeof data.access_token !== "string") {
      throw new Error("YouTube authorization expired or was revoked. Reconnect this channel.");
    }
    const tokenExpiresAt = typeof data.expires_in === "number"
      ? new Date(Date.now() + data.expires_in * 1000).toISOString() : null;
    const admin = createAdminClient();
    const { error } = await admin.from("social_accounts").update({
      access_token_encrypted: await encryptSocialToken(data.access_token),
      token_expires_at: tokenExpiresAt,
      last_error: null, status: "connected", updated_at: new Date().toISOString(),
    }).eq("id", account.id);
    if (error) throw new Error("Could not save YouTube's refreshed authorization.");
    return data.access_token;
  }

  if (account.platform === "x" && account.refresh_token_encrypted) {
    const config = getProviderConfig("x");
    if (!config.clientId || !config.clientSecret || !config.tokenUrl) throw new Error("X OAuth is not configured.");
    const refreshToken = await decryptSocialToken(account.refresh_token_encrypted);
    const body = new URLSearchParams({
      refresh_token: refreshToken,
      grant_type: "refresh_token",
      client_id: config.clientId,
    });
    const response = await fetch(config.tokenUrl, {
      method: "POST",
      headers: {
        "content-type": "application/x-www-form-urlencoded",
        Authorization: "Basic " + Buffer.from(config.clientId + ":" + config.clientSecret).toString("base64"),
      },
      body,
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    });
    const data = await response.json().catch(() => ({})) as Record<string, unknown>;
    if (!response.ok || typeof data.access_token !== "string") {
      const detail =
        typeof data.error_description === "string" ? data.error_description :
        typeof data.error === "string" ? data.error :
        `HTTP ${response.status}`;
      throw new Error("X authorization refresh failed: " + detail.slice(0, 240) + ". Reconnect the account if this persists.");
    }
    const supabase = createAdminClient();
    const tokenExpiresAt = typeof data.expires_in === "number"
      ? new Date(Date.now() + data.expires_in * 1000).toISOString()
      : null;
    const nextRefreshToken = typeof data.refresh_token === "string" ? data.refresh_token : refreshToken;
    await supabase.from("social_accounts").update({
      access_token_encrypted: await encryptSocialToken(data.access_token),
      refresh_token_encrypted: await encryptSocialToken(nextRefreshToken),
      token_expires_at: tokenExpiresAt,
      status: "connected",
      last_error: null,
      updated_at: new Date().toISOString(),
    }).eq("id", account.id);
    return data.access_token;
  }

  if (account.platform !== "linkedin" || !account.refresh_token_encrypted) throw new Error("Social account authorization has expired. Reconnect the account.");
  if (account.refresh_token_expires_at && new Date(account.refresh_token_expires_at).getTime() <= now) throw new Error("Social account refresh authorization has expired. Reconnect the account.");
  const config = getProviderConfig("linkedin");
  if (!config.clientId || !config.clientSecret || !config.tokenUrl) throw new Error("LinkedIn OAuth is not configured.");
  const refreshToken = await decryptSocialToken(account.refresh_token_encrypted);
  const body = new URLSearchParams({ grant_type: "refresh_token", refresh_token: refreshToken, client_id: config.clientId, client_secret: config.clientSecret });
  const response = await fetch(config.tokenUrl, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body, cache: "no-store", signal: AbortSignal.timeout(15000) });
  const data = await response.json() as Record<string, unknown>;
  if (!response.ok || typeof data.access_token !== "string") throw new Error("Social authorization refresh failed. Reconnect the account.");
  const supabase = createAdminClient();
  const tokenExpiresAt = typeof data.expires_in === "number" ? new Date(Date.now() + data.expires_in * 1000).toISOString() : null;
  const nextRefreshToken = typeof data.refresh_token === "string" ? data.refresh_token : refreshToken;
  const refreshTokenExpiresAt = typeof data.refresh_token_expires_in === "number" ? new Date(Date.now() + data.refresh_token_expires_in * 1000).toISOString() : account.refresh_token_expires_at ?? null;
  await supabase.from("social_accounts").update({ access_token_encrypted: await encryptSocialToken(data.access_token), refresh_token_encrypted: await encryptSocialToken(nextRefreshToken), token_expires_at: tokenExpiresAt, refresh_token_expires_at: refreshTokenExpiresAt, status: "connected", last_error: null, updated_at: new Date().toISOString() }).eq("id", account.id);
  return data.access_token;
}

export async function markSocialAccountError(accountId: string, message: string, status: "error" | "expired" = "error") {
  const supabase = createAdminClient();
  await supabase.from("social_accounts").update({ status, last_error: message, updated_at: new Date().toISOString() }).eq("id", accountId);
}
