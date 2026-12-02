import {discoverLinkedInPages} from "@/lib/social/linkedin-pages";
import {hasLinkedInPageScopes} from "@/lib/social/linkedin-pages-policy";
import {requireVerifiedStepUp} from "@/lib/auth/require-step-up";
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { getInstagramDirectProviderConfig, requireInstagramDirectProvider, requireProviderClient } from "@/lib/social/social-oauth";
import { saveSocialAccount } from "@/lib/social/social-account-persistence";
import { encryptSocialToken } from "@/lib/social/social-token-crypto";
import type { SocialPlatform } from "@/lib/social/social-account-types";
import { PINTEREST_SCOPES, pinterestBasicAuthorization, parsePinterestGrantedScopes } from "@/lib/social/pinterest";
import { exchangeTikTokCode, fetchTikTokCreatorInfo, fetchTikTokUser, verifyTikTokState } from "@/lib/social/tiktok-oauth";
import { BLUESKY_OAUTH_SCOPE, getBlueskyOAuthClient } from "@/lib/social/bluesky-oauth";
import { Agent } from "@atproto/api";
import { recordOperationalEvent, resolveOperationalEvent } from "@/lib/operations/monitoring";

function redirectToAccounts(request: Request, brandId: string, params: Record<string, string>) {
  const url = new URL("/dashboard/brands/" + brandId + "/social-accounts", request.url);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  return NextResponse.redirect(url);
}

async function resolveReturnTo(request: Request): Promise<string | null> {
  try {
    return (await cookies()).get("arstar_oauth_return_to")?.value ?? null;
  } catch {
    return null;
  }
}

async function exchangeCode(platform: SocialPlatform, code: string, redirectUri: string, codeVerifier?: string | null) {
  const config = requireProviderClient(platform);
  // Pinterest v5 exchanges OAuth codes with HTTP Basic client credentials.
  if (platform === "pinterest") {
    const response = await fetch(config.tokenUrl, {
      method: "POST",
      headers: {
        "content-type": "application/x-www-form-urlencoded",
        Authorization: pinterestBasicAuthorization(config.clientId, config.clientSecret),
      },
      body: new URLSearchParams({ code, redirect_uri: redirectUri, grant_type: "authorization_code" }),
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    });
    const result = await response.json().catch(() => ({})) as Record<string, unknown>;
    if (!response.ok || typeof result.access_token !== "string") {
      throw new Error("Pinterest OAuth token exchange failed. Check app permissions, credentials and exact callback URL.");
    }
    return result;
  }
  const body = new URLSearchParams({ client_id: config.clientId, code, redirect_uri: redirectUri, grant_type: "authorization_code" });
  if (config.clientSecret) body.set("client_secret", config.clientSecret);
  if (codeVerifier) body.set("code_verifier", codeVerifier);
  const response = await fetch(config.tokenUrl, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body, cache: "no-store", signal: AbortSignal.timeout(15000) });
  const data = await response.json() as Record<string, unknown>;
  if (!response.ok || typeof data.access_token !== "string") throw new Error("Provider token exchange failed.");
  return data;
}

async function exchangeInstagramDirectCode(code: string, redirectUri: string) {
  const config = requireInstagramDirectProvider();
  const body = new URLSearchParams({
    client_id: config.clientId,
    client_secret: config.clientSecret,
    grant_type: "authorization_code",
    redirect_uri: redirectUri,
    code,
  });
  const response = await fetch(config.tokenUrl, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body,
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
  });
  const data = await response.json() as Record<string, unknown>;
  const rawData = Array.isArray(data.data) ? data.data[0] as Record<string, unknown> | undefined : null;
  const accessToken = typeof data.access_token === "string" ? data.access_token : typeof rawData?.access_token === "string" ? rawData.access_token : null;
  if (!response.ok || !accessToken) throw new Error("Direct Instagram token exchange failed.");
  return { ...data, ...(rawData ?? {}), access_token: accessToken };
}

async function exchangeInstagramLongLivedToken(shortLivedToken: string) {
  const config = getInstagramDirectProviderConfig();
  if (!config.clientSecret) throw new Error("Direct Instagram Login secret is not configured.");
  const url = new URL("https://graph.instagram.com/access_token");
  url.searchParams.set("grant_type", "ig_exchange_token");
  url.searchParams.set("client_secret", config.clientSecret);
  url.searchParams.set("access_token", shortLivedToken);
  const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(15000) });
  const data = await response.json() as Record<string, unknown>;
  if (!response.ok || typeof data.access_token !== "string") throw new Error("Unable to create the long-lived Instagram access token.");
  return data;
}

async function fetchInstagramDirectProfile(accessToken: string) {
  const url = new URL("https://graph.instagram.com/v24.0/me");
  url.searchParams.set("fields", "user_id,username,name,account_type");
  url.searchParams.set("access_token", accessToken);
  const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(15000) });
  const data = await response.json() as Record<string, unknown>;
  if (!response.ok) throw new Error("Unable to load the direct Instagram profile.");
  const id = typeof data.user_id === "string" ? data.user_id : typeof data.id === "string" ? data.id : null;
  if (!id) throw new Error("Instagram did not return an account ID.");
  return {
    id,
    username: typeof data.username === "string" ? data.username : null,
    name: typeof data.name === "string" ? data.name : null,
    accountType: typeof data.account_type === "string" ? data.account_type : null,
  };
}

async function exchangeXCode(code: string, redirectUri: string, codeVerifier: string) {
  const config = requireProviderClient("x");
  const body = new URLSearchParams({ client_id: config.clientId, code, redirect_uri: redirectUri, grant_type: "authorization_code", code_verifier: codeVerifier });
  const headers: Record<string, string> = { "content-type": "application/x-www-form-urlencoded" };
  if (config.clientSecret) {
    headers.Authorization = "Basic " + Buffer.from(config.clientId + ":" + config.clientSecret).toString("base64");
    body.delete("client_secret");
  }
  const response = await fetch(config.tokenUrl, { method: "POST", headers, body, cache: "no-store", signal: AbortSignal.timeout(15000) });
  const data = await response.json() as Record<string, unknown>;
  if (!response.ok || typeof data.access_token !== "string") {
    const detail = typeof data.error_description === "string" ? data.error_description : typeof data.error === "string" ? data.error : null;
    console.error("X OAuth token exchange failed", { status: response.status, error: data.error, error_description: data.error_description });
    throw new Error(detail ? "X token exchange failed: " + detail : "X token exchange failed.");
  }
  return data;
}

async function exchangeThreadsLongLivedToken(shortToken: string) {
  const secret = process.env.THREADS_APP_SECRET;
  if (!secret) throw new Error("Threads App Secret is not configured.");
  const url = new URL("https://graph.threads.com/access_token");
  url.searchParams.set("grant_type", "th_exchange_token");
  url.searchParams.set("client_secret", secret);
  url.searchParams.set("access_token", shortToken);
  const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(15000) });
  const payload = await response.json().catch(() => ({})) as Record<string, unknown>;
  if (!response.ok || typeof payload.access_token !== "string") throw new Error("Threads long-lived token exchange failed.");
  return { accessToken: payload.access_token, expiresAt: typeof payload.expires_in === "number"
    ? new Date(Date.now() + payload.expires_in * 1000).toISOString() : null };
}

async function fetchThreadsProfile(accessToken: string) {
  const url = new URL("https://graph.threads.com/me");
  url.searchParams.set("fields", "id,username,name");
  const response = await fetch(url, { headers: { Authorization: "Bearer " + accessToken }, cache: "no-store", signal: AbortSignal.timeout(15000) });
  const data = await response.json().catch(() => ({})) as Record<string, unknown>;
  if (!response.ok || (typeof data.id !== "string" && typeof data.id !== "number"))
    throw new Error("Threads profile could not be verified.");
  return { id: String(data.id), username: typeof data.username === "string" ? data.username : null,
    name: typeof data.name === "string" ? data.name : null };
}

async function fetchXProfile(accessToken: string) {
  const response = await fetch("https://api.x.com/2/users/me?user.fields=name,username,profile_image_url", { headers: { Authorization: "Bearer " + accessToken }, cache: "no-store", signal: AbortSignal.timeout(15000) });
  const data = await response.json() as { data?: Record<string, unknown> };
  if (!response.ok || typeof data.data?.id !== "string") throw new Error("Unable to load X profile.");
  return { id: data.data.id, name: typeof data.data.name === "string" ? data.data.name : null, username: typeof data.data.username === "string" ? data.data.username : null, profileUrl: typeof data.data.username === "string" ? "https://x.com/" + data.data.username : null };
}

async function fetchGoogleBusinessLocations(accessToken: string) {
  // Google requires a separately approved Business Profile API project.
  const headers={Authorization:"Bearer "+accessToken};
  const accountsResponse=await fetch("https://mybusinessaccountmanagement.googleapis.com/v1/accounts?pageSize=50",{headers,cache:"no-store",signal:AbortSignal.timeout(15000)});
  const accountsPayload=await accountsResponse.json().catch(()=>({})) as {accounts?:Array<{name?:string;accountName?:string}>;error?:{message?:string}};
  if(!accountsResponse.ok)throw new Error("Google Business Profile access is unavailable. Check API approval and permissions: "+String(accountsPayload.error?.message||accountsResponse.status).slice(0,140));
  const accounts=(accountsPayload.accounts||[]).filter(a=>typeof a.name==="string" && a.name.startsWith("accounts/") && a.name.split("/").length===2).slice(0,30);
  const locations:Array<{name:string;title:string;accountName:string}>=[];
  for(const account of accounts){
    if(locations.length>=100)break;
    const url=new URL("https://mybusinessbusinessinformation.googleapis.com/v1/"+account.name+"/locations");
    url.searchParams.set("readMask","name,title,storeCode");
    url.searchParams.set("pageSize","100");
    const response=await fetch(url,{headers,cache:"no-store",signal:AbortSignal.timeout(15000)});
    const payload=await response.json().catch(()=>({})) as {locations?:Array<{name?:string;title?:string}>;error?:{message?:string}};
    if(!response.ok)throw new Error("Google Business locations could not be listed: "+String(payload.error?.message||response.status).slice(0,140));
    for(const location of payload.locations||[]){
      if(typeof location.name==="string" && location.name.startsWith("locations/") && location.name.split("/").length===2){
        locations.push({name:location.name,title:location.title||"Business location",accountName:account.accountName||account.name!});
      }
      if(locations.length>=100)break;
    }
  }
  return locations;
}

async function fetchLinkedInProfile(accessToken: string) {
  const response = await fetch("https://api.linkedin.com/v2/userinfo", { headers: { Authorization: "Bearer " + accessToken }, cache: "no-store", signal: AbortSignal.timeout(15000) });
  const data = await response.json() as Record<string, unknown>;
  if (!response.ok || typeof data.sub !== "string") throw new Error("Unable to load LinkedIn profile.");
  return { id: data.sub, name: typeof data.name === "string" ? data.name : null, username: null, profileUrl: null };
}

async function fetchMetaPages(accessToken: string) {
  const response = await fetch("https://graph.facebook.com/v24.0/me/accounts?fields=id,name,access_token,category,link&access_token=" + encodeURIComponent(accessToken), { cache: "no-store", signal: AbortSignal.timeout(15000) });
  const data = await response.json() as { data?: Array<Record<string, unknown>> };
  if (!response.ok || !Array.isArray(data.data)) throw new Error("Unable to load Meta Pages.");
  return data.data;
}

async function fetchMetaGrantedPermissions(accessToken: string) {
  const url = new URL("https://graph.facebook.com/v24.0/me/permissions");
  url.searchParams.set("access_token", accessToken);
  const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(15000) });
  const data = await response.json().catch(() => ({})) as {
    data?: Array<{ permission?: unknown; status?: unknown }>;
    error?: { message?: unknown };
  };
  if (!response.ok || !Array.isArray(data.data)) {
    const detail = typeof data.error?.message === "string" ? data.error.message : "Unable to read granted Meta permissions.";
    throw new Error(detail);
  }
  return [...new Set(
    data.data
      .filter((item) => item?.status === "granted" && typeof item.permission === "string")
      .map((item) => String(item.permission)),
  )].sort();
}

async function fetchMetaInstagramAccounts(page: Record<string, unknown>, pageAccessToken: string) {
  const pageId = typeof page.id === "string" ? page.id : "";
  if (!pageId) return [];
  const response = await fetch("https://graph.facebook.com/v24.0/" + pageId + "?fields=instagram_business_account&access_token=" + encodeURIComponent(pageAccessToken), { cache: "no-store", signal: AbortSignal.timeout(15000) });
  const data = await response.json() as { instagram_business_account?: { id?: string } };
  const igId = data.instagram_business_account?.id;
  return igId ? [igId] : [];
}

export async function GET(request: Request, context: { params: Promise<{ provider: string }> }) {
  const { provider } = await context.params;
  const platform = provider as SocialPlatform;
  if (!["facebook", "instagram", "linkedin", "x", "threads", "youtube", "pinterest", "google_business", "tiktok", "bluesky"].includes(platform)) return NextResponse.json({ error: "Unsupported OAuth provider." }, { status: 400 });

  const url = new URL(request.url);
  const state = url.searchParams.get("state");
  const code = url.searchParams.get("code");
  const providerError = url.searchParams.get("error_description") ?? url.searchParams.get("error");
  if (!state) return NextResponse.json({ error: "OAuth state is required." }, { status: 400 });

  const directInstagram = platform === "instagram" && state.startsWith("igdirect_");
  const supabase = await createClient();
  const { data: oauthState, error: stateError } = await supabase.from("social_oauth_states").select("id,state,brand_id,user_id,provider,redirect_uri,code_verifier,expires_at,consumed_at").eq("state", state).maybeSingle();
  if (stateError || !oauthState) return NextResponse.json({ error: "Invalid OAuth state." }, { status: 400 });
  if (oauthState.provider !== platform) return NextResponse.json({ error: "OAuth provider mismatch." }, { status: 400 });
  if (oauthState.consumed_at || new Date(oauthState.expires_at).getTime() < Date.now()) return redirectToAccounts(request, oauthState.brand_id, { error: "OAuth session expired." });

  const { data: claimsData } = await supabase.auth.getClaims();
  if (!claimsData?.claims?.sub || claimsData.claims.sub !== oauthState.user_id) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

  const { data: consumedState, error: consumeError } = await supabase.from("social_oauth_states").update({ consumed_at: new Date().toISOString() }).eq("id", oauthState.id).is("consumed_at", null).select("id").maybeSingle();
  if (consumeError || !consumedState) return redirectToAccounts(request, oauthState.brand_id, { error: "OAuth session was already used." });
  if (providerError) return redirectToAccounts(request, oauthState.brand_id, { error: providerError });
  if (!code) return redirectToAccounts(request, oauthState.brand_id, { error: "OAuth authorization code missing." });

  try {
    if (directInstagram) {
      const shortToken = await exchangeInstagramDirectCode(code, oauthState.redirect_uri);
      const longToken = await exchangeInstagramLongLivedToken(shortToken.access_token);
      const accessToken = String(longToken.access_token);
      const profile = await fetchInstagramDirectProfile(accessToken);
      const scopes = ["instagram_business_basic", "instagram_business_content_publish"];
      const tokenExpiresAt = typeof longToken.expires_in === "number" ? new Date(Date.now() + longToken.expires_in * 1000).toISOString() : null;

      await saveSocialAccount({
        brandId: oauthState.brand_id,
        platform: "instagram",
        providerAccountId: profile.id,
        accountName: profile.name ?? profile.username,
        username: profile.username,
        profileUrl: profile.username ? "https://www.instagram.com/" + profile.username : null,
        accessToken,
        refreshToken: null,
        tokenExpiresAt,
        refreshTokenExpiresAt: null,
        scopes,
        metadata: {
          provider: "meta-instagram-login",
          connectionMethod: "instagram_login",
          accountType: profile.accountType,
        },
      });

      await resolveOperationalEvent("oauth:" + oauthState.brand_id + ":instagram");
      return redirectToAccounts(request, oauthState.brand_id, { connected: "instagram" });
    }

    if (platform === "tiktok") {
      const browserState = (await cookies()).get("arstarcom_tiktok_oauth")?.value;
      if (!state || !browserState || state !== browserState) {
        return redirectToAccounts(request, oauthState.brand_id, { error: "TikTok authorization session expired or does not match this browser. Start the connection again." });
      }
      const verified = verifyTikTokState(state);
      if (verified.brandId !== oauthState.brand_id || verified.userId !== oauthState.user_id) {
        return redirectToAccounts(request, oauthState.brand_id, { error: "TikTok authorization belongs to a different session." });
      }
      if (providerError) return redirectToAccounts(request, oauthState.brand_id, { error: providerError });
      if (!code) return redirectToAccounts(request, oauthState.brand_id, { error: "TikTok did not return an authorization code." });

      const token = await exchangeTikTokCode(code, oauthState.redirect_uri);
      const accessToken = String(token.access_token);
      const refreshToken = typeof token.refresh_token === "string" ? token.refresh_token : null;
      const user = await fetchTikTokUser(accessToken);
      const grantedScopes = (typeof token.scope === "string" ? token.scope : url.searchParams.get("scopes") ?? "")
        .split(/[\s,]+/).map(s => s.trim()).filter(Boolean);
      let creator: Awaited<ReturnType<typeof fetchTikTokCreatorInfo>> | null = null;
      let creatorInfoIssue: string | null = null;
      if (grantedScopes.includes("video.publish")) {
        try { creator = await fetchTikTokCreatorInfo(accessToken); }
        catch (error) { creatorInfoIssue = error instanceof Error ? error.message.slice(0, 220) : "TikTok Direct Post access could not be verified."; }
      } else {
        creatorInfoIssue = "TikTok has not granted video.publish for this account.";
      }
      const expiresAt = typeof token.expires_in === "number"
        ? new Date(Date.now() + token.expires_in * 1000).toISOString() : null;
      const refreshExpiresAt = typeof token.refresh_expires_in === "number"
        ? new Date(Date.now() + token.refresh_expires_in * 1000).toISOString() : null;

      await saveSocialAccount({
        brandId: oauthState.brand_id,
        platform: "tiktok",
        providerAccountId: String(token.open_id || user.open_id),
        accountName: creator?.creator_nickname || user.display_name || "TikTok account",
        username: creator?.creator_username || null,
        profileUrl: creator?.creator_username ? "https://www.tiktok.com/@" + creator.creator_username : null,
        accessToken,
        refreshToken,
        tokenExpiresAt: expiresAt,
        refreshTokenExpiresAt: refreshExpiresAt,
        scopes: grantedScopes,
        metadata: {
          provider: "tiktok",
          creatorInfo: creator,
          creatorInfoIssue,
          publishingPermissionVerified: grantedScopes.includes("video.publish") && Boolean(creator),
          avatarUrl: user.avatar_url ?? null,
        },
      });

      await resolveOperationalEvent("oauth:" + oauthState.brand_id + ":tiktok");
      const tiktokReturnTo = await resolveReturnTo(request);
      if (tiktokReturnTo) {
        const response = NextResponse.redirect(new URL(tiktokReturnTo, request.url));
        response.cookies.set("arstar_oauth_return_to", "", { path: "/", maxAge: 0 });
        return response;
      }
      return redirectToAccounts(request, oauthState.brand_id, { connected: "tiktok" });
    }

    if (platform === "bluesky") {
      const client = await getBlueskyOAuthClient();
      const result = await client.callback(url.searchParams);
      if (typeof result.state !== "string" || !result.state) {
        return redirectToAccounts(request, oauthState.brand_id, { error: "Invalid Bluesky OAuth application state." });
      }
      let context: { brandId?: string; createdAt?: number };
      try {
        context = JSON.parse(Buffer.from(result.state, "base64url").toString("utf8")) as { brandId?: string; createdAt?: number };
      } catch {
        return redirectToAccounts(request, oauthState.brand_id, { error: "Invalid Bluesky OAuth application state." });
      }
      if (context.brandId !== oauthState.brand_id || !context.createdAt || Date.now() - context.createdAt > 10 * 60 * 1000) {
        return redirectToAccounts(request, oauthState.brand_id, { error: "Invalid or expired Bluesky OAuth application state." });
      }
      const session = result.session;
      const agent = new Agent(session);
      const profile = await agent.getProfile({ actor: session.did });

      await saveSocialAccount({
        brandId: oauthState.brand_id,
        platform: "bluesky",
        providerAccountId: session.did,
        accountName: profile.data.displayName ?? profile.data.handle,
        username: profile.data.handle,
        profileUrl: "https://bsky.app/profile/" + profile.data.handle,
        accessToken: "",
        refreshToken: null,
        tokenExpiresAt: null,
        scopes: BLUESKY_OAUTH_SCOPE.split(" "),
        metadata: {
          provider: "bluesky",
          authMethod: "oauth",
          did: session.did,
          handle: profile.data.handle,
        },
      });

      await resolveOperationalEvent("oauth:" + oauthState.brand_id + ":bluesky");
      const blueskyReturnTo = await resolveReturnTo(request);
      if (blueskyReturnTo) {
        const response = NextResponse.redirect(new URL(blueskyReturnTo, request.url));
        response.cookies.set("arstar_oauth_return_to", "", { path: "/", maxAge: 0 });
        return response;
      }
      return redirectToAccounts(request, oauthState.brand_id, { connected: "bluesky" });
    }

    const token = platform === "x" ? await exchangeXCode(code, oauthState.redirect_uri, oauthState.code_verifier ?? "") : await exchangeCode(platform, code, oauthState.redirect_uri, oauthState.code_verifier);
    const accessToken = String(token.access_token);
    const refreshToken = typeof token.refresh_token === "string" ? token.refresh_token : null;
    const tokenExpiresAt = typeof token.expires_in === "number" ? new Date(Date.now() + token.expires_in * 1000).toISOString() : null;
    const refreshTokenExpiresAt = typeof token.refresh_token_expires_in === "number" ? new Date(Date.now() + token.refresh_token_expires_in * 1000).toISOString() : null;
    const grantedMetaPermissions = platform === "facebook" || platform === "instagram"
      ? await fetchMetaGrantedPermissions(accessToken)
      : [];

    if (platform === "pinterest") {
      const profileResponse = await fetch("https://api.pinterest.com/v5/user_account", {
        headers: { Authorization: "Bearer " + accessToken },
        cache: "no-store",
        signal: AbortSignal.timeout(12000),
      });
      const profile = await profileResponse.json().catch(() => ({})) as Record<string, unknown>;
      if (!profileResponse.ok || typeof profile.id !== "string" || !/^\d+$/.test(profile.id)) {
        throw new Error("Pinterest did not confirm the account identity. Check permissions and reconnect.");
      }
      const actualScopes = parsePinterestGrantedScopes(token.scope);
      if (PINTEREST_SCOPES.some(scope => !actualScopes.includes(scope))) {
        throw new Error("Pinterest did not grant the required permissions for image Pins and board selection.");
      }
      const username = typeof profile.username === "string" ? profile.username : null;
      await saveSocialAccount({
        brandId: oauthState.brand_id, platform: "pinterest", providerAccountId: profile.id,
        accountName: typeof profile.business_name === "string" && profile.business_name.trim()
          ? profile.business_name : username ?? "Pinterest account",
        username, profileUrl: username ? "https://www.pinterest.com/" + encodeURIComponent(username) + "/" : null,
        accessToken, refreshToken, tokenExpiresAt, refreshTokenExpiresAt, scopes: actualScopes,
        metadata: {
          provider: "pinterest",
          connectionMethod: "pinterest_oauth",
          publishingValidation: "pending",
          connectedAt: new Date().toISOString(),
        },
      });
    } else if (platform === "google_business") {
      if (!refreshToken) throw new Error("Google did not grant offline Business Profile access. Reconnect and approve the requested permissions.");
      const actualScopes=typeof token.scope==="string"?token.scope.split(/\s+/).filter(Boolean):[];
      if (!actualScopes.includes("https://www.googleapis.com/auth/business.manage")) throw new Error("Google Business Profile management permission was not granted.");
      const locations=await fetchGoogleBusinessLocations(accessToken);
      if(!locations.length) throw new Error("This Google account has no accessible Business Profile locations, or the API is not approved.");
      const encryptedAccess=await encryptSocialToken(accessToken);
      const encryptedRefresh=await encryptSocialToken(refreshToken);
      const expiresAt=new Date(Date.now()+15*60*1000).toISOString();
      for(const location of locations){
        const {error:candidateError}=await supabase.from("social_connection_candidates").insert({
          brand_id:oauthState.brand_id,user_id:oauthState.user_id,platform:"google_business",
          provider_account_id:location.name,account_name:location.title,
          access_token_encrypted:encryptedAccess,refresh_token_encrypted:encryptedRefresh,
          token_expires_at:tokenExpiresAt,scopes:actualScopes,
          metadata:{provider:"google_business",accountName:location.accountName,connectionMethod:"google_oauth"},
          expires_at:expiresAt
        });
        if(candidateError)throw new Error("Unable to save Business Profile location choices.");
      }
    } else if (platform === "youtube") {
      if (!refreshToken) {
        throw new Error("Google did not grant offline YouTube access. Reconnect and approve the requested permissions.");
      }
      const response = await fetch("https://www.googleapis.com/youtube/v3/channels?part=id,snippet&mine=true", {
        headers: { Authorization: "Bearer " + accessToken }, cache: "no-store",
        signal: AbortSignal.timeout(10000),
      });
      const payload = await response.json().catch(() => ({})) as {
        items?: Array<{ id?: string; snippet?: { title?: string; customUrl?: string } }>;
        error?: { message?: string };
      };
      if (!response.ok) {
        throw new Error("YouTube channel lookup failed: " + String(payload.error?.message || response.status).slice(0,180));
      }
      const channel = payload.items?.find((item) => typeof item.id === "string" && item.id.length > 0);
      if (!channel?.id) {
        throw new Error("No YouTube channel was available to this Google account. Create or select a channel in YouTube first.");
      }
      const actualScopes = typeof token.scope === "string" ? token.scope.split(/\s+/).filter(Boolean) : [];
      const requiredScopes = ["https://www.googleapis.com/auth/youtube.readonly", "https://www.googleapis.com/auth/youtube.upload"];
      if (requiredScopes.some((scope) => !actualScopes.includes(scope))) {
        throw new Error("Google did not grant both YouTube channel access and video upload permission.");
      }
      await saveSocialAccount({
        brandId: oauthState.brand_id,
        platform: "youtube",
        providerAccountId: channel.id,
        accountName: channel.snippet?.title || "YouTube channel",
        username: channel.snippet?.customUrl || null,
        profileUrl: "https://www.youtube.com/channel/" + encodeURIComponent(channel.id),
        accessToken, refreshToken, tokenExpiresAt, refreshTokenExpiresAt, scopes: actualScopes,
        metadata: {
          provider: "youtube",
          connectionMethod: "google_oauth",
          publishingValidation: "pending",
          connectedAt: new Date().toISOString(),
        },
      });
    } else if (platform === "threads") {
      const longToken = await exchangeThreadsLongLivedToken(accessToken);
      const profile = await fetchThreadsProfile(longToken.accessToken);
      await saveSocialAccount({
        brandId: oauthState.brand_id, platform: "threads", providerAccountId: profile.id,
        accountName: profile.name ?? profile.username, username: profile.username,
        profileUrl: profile.username ? "https://www.threads.com/@" + profile.username : null,
        accessToken: longToken.accessToken, refreshToken: null,
        tokenExpiresAt: longToken.expiresAt, refreshTokenExpiresAt: null,
        scopes: ["threads_basic", "threads_content_publish"],
        metadata: { provider: "threads", connectionMethod: "threads_oauth" },
      });
    } else if (platform === "x") {
      const profile = await fetchXProfile(accessToken);
      await saveSocialAccount({ brandId: oauthState.brand_id, platform, providerAccountId: profile.id, accountName: profile.name, username: profile.username, profileUrl: profile.profileUrl, accessToken, refreshToken, tokenExpiresAt, refreshTokenExpiresAt, scopes: typeof token.scope === "string" ? token.scope.split(" ").filter(Boolean) : ["tweet.read", "tweet.write", "users.read", "offline.access", "media.write"], metadata: { provider: "x" } });
    } else if (platform === "linkedin" && state.startsWith("lipages_")) {
      if(process.env.LINKEDIN_PAGE_CONNECTIONS_ENABLED!=="true"||!(await requireVerifiedStepUp()))throw new Error("LinkedIn Page authorization unavailable.");
      const {data:brand}=await supabase.from("brands").select("workspace_id,status").eq("id",oauthState.brand_id).maybeSingle();
      if(!brand||brand.status==="archived")throw new Error("Brand unavailable.");
      const {data:member}=await supabase.from("workspace_members").select("role").eq("workspace_id",brand.workspace_id).eq("user_id",oauthState.user_id).maybeSingle();
      if(!member||!["owner","admin"].includes(member.role))throw new Error("Administrator access required.");
      const scopes=typeof token.scope==="string"?token.scope.split(/[\s,]+/).filter(Boolean):[];
      if(!hasLinkedInPageScopes(scopes))throw new Error("LinkedIn did not confirm Page permissions.");
      const pages=await discoverLinkedInPages(accessToken);
      if(!pages.length)throw new Error("No eligible LinkedIn Pages were returned.");
      const encrypted=await encryptSocialToken(accessToken);
      const expires_at=new Date(Date.now()+15*60*1000).toISOString();
      const {error:saveError}=await supabase.from("social_connection_candidates").insert(pages.map(page=>({brand_id:oauthState.brand_id,user_id:oauthState.user_id,platform:"linkedin",provider_account_id:page.id,account_name:page.name,access_token_encrypted:encrypted,token_expires_at:tokenExpiresAt,scopes,metadata:{provider:"linkedin",accountType:"organization",authorUrn:"urn:li:organization:"+page.id},expires_at})));
      if(saveError)throw new Error("LinkedIn Page selection unavailable.");
      return redirectToAccounts(request,oauthState.brand_id,{select:"linkedin"});
    } else if (platform === "linkedin") {
      const profile = await fetchLinkedInProfile(accessToken);
      await saveSocialAccount({ brandId: oauthState.brand_id, platform, providerAccountId: profile.id, accountName: profile.name, username: profile.username, profileUrl: profile.profileUrl, accessToken, refreshToken, tokenExpiresAt, refreshTokenExpiresAt, scopes: typeof token.scope === "string" ? token.scope.split(/\s+/).filter(Boolean) : (process.env.LINKEDIN_ENABLE_POST_ANALYTICS === "true" ? ["openid", "profile", "email", "w_member_social", "r_member_postAnalytics"] : ["openid", "profile", "email", "w_member_social"]), metadata: { provider: "linkedin", authorUrn: "urn:li:person:" + profile.id } });
    } else {
      const pages = await fetchMetaPages(accessToken);
      if (!pages.length) throw new Error("No Facebook Pages were available for this account.");
      let saved = 0;
      const candidateExpiresAt = new Date(Date.now() + 30 * 60 * 1000).toISOString();
      for (const page of pages) {
        const pageId = typeof page.id === "string" ? page.id : null;
        const pageName = typeof page.name === "string" ? page.name : null;
        const pageAccessToken = typeof page.access_token === "string" ? page.access_token : null;
        const link = typeof page.link === "string" ? page.link : null;
        if (!pageId || !pageAccessToken) continue;
        if (platform === "facebook") {
          const encrypted = await encryptSocialToken(pageAccessToken);
          await supabase.from("social_connection_candidates").insert({
            brand_id: oauthState.brand_id,
            user_id: oauthState.user_id,
            platform: "facebook",
            provider_account_id: pageId,
            account_name: pageName,
            profile_url: link,
            access_token_encrypted: encrypted,
            token_expires_at: tokenExpiresAt,
            scopes: grantedMetaPermissions,
            metadata: {
              provider: "meta",
              pageId,
              grantedPermissionsCapturedAt: new Date().toISOString(),
            },
            expires_at: candidateExpiresAt,
          });
          saved += 1;
        } else {
          const instagramAccounts = await fetchMetaInstagramAccounts(page, pageAccessToken);
          for (const instagramId of instagramAccounts) {
            const encrypted = await encryptSocialToken(pageAccessToken);
            await supabase.from("social_connection_candidates").insert({
              brand_id: oauthState.brand_id,
              user_id: oauthState.user_id,
              platform: "instagram",
              provider_account_id: instagramId,
              account_name: pageName,
              access_token_encrypted: encrypted,
              token_expires_at: tokenExpiresAt,
              scopes: grantedMetaPermissions,
              metadata: {
                provider: "meta",
                facebookPageId: pageId,
                connectionMethod: "facebook_login",
                grantedPermissionsCapturedAt: new Date().toISOString(),
              },
              expires_at: candidateExpiresAt,
            });
            saved += 1;
          }
        }
      }
      if (!saved) throw new Error(platform === "instagram" ? "No Instagram business account was found on the connected Pages." : "No Facebook Page could be connected.");
    }
    await resolveOperationalEvent("oauth:" + oauthState.brand_id + ":" + platform);
    const returnTo = await resolveReturnTo(request);
    if (returnTo) {
      const response = NextResponse.redirect(new URL(returnTo, request.url));
      response.cookies.set("arstar_oauth_return_to", "", { path: "/", maxAge: 0 });
      return response;
    }
    if (platform === "facebook" || platform === "instagram" || platform === "google_business") return redirectToAccounts(request, oauthState.brand_id, { select: platform });
    return redirectToAccounts(request, oauthState.brand_id, { connected: platform });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Social account connection failed.";
    await recordOperationalEvent({
      dedupeKey: "oauth:" + oauthState.brand_id + ":" + platform,
      category: "oauth",
      severity: "error",
      source: "api/social/oauth/callback",
      summary: message,
      brandId: oauthState.brand_id,
      details: {
        provider: platform,
        directInstagram,
      },
    });
    const errorReturnTo = await resolveReturnTo(request);
    if (errorReturnTo) {
      const response = NextResponse.redirect(new URL(errorReturnTo, request.url));
      response.cookies.set("arstar_oauth_return_to", "", { path: "/", maxAge: 0 });
      return response;
    }
    return redirectToAccounts(request, oauthState.brand_id, { error: message });
  }
}
