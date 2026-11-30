import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import { getValidSocialAccessToken, markSocialAccountError } from "@/lib/social/social-token-lifecycle";
import { normalizeSocialScopes } from "@/lib/social/social-scopes";
import { getBlueskyOAuthClient } from "@/lib/social/bluesky-oauth";

type HealthAccount = {
  id: string;
  platform: string;
  provider_account_id: string;
  account_name: string | null;
  username: string | null;
  status: string;
  scopes: string[] | null;
  access_token_encrypted: string | null;
  refresh_token_encrypted: string | null;
  token_expires_at: string | null;
  refresh_token_expires_at: string | null;
  metadata: Record<string, unknown> | null;
};

export type SocialAccountHealthResult = {
  account: {
    id: string;
    platform: string;
    accountName: string | null;
    username: string | null;
    providerAccountId: string;
    status: string;
    scopes: string[];
    tokenExpiresAt: string | null;
    refreshTokenExpiresAt: string | null;
    hasRefreshToken: boolean;
  };
  provider: {
    ok: boolean;
    status: number | null;
    profile?: Record<string, unknown> | null;
    permissions?: unknown[];
    error: unknown;
    needsReconnect?: boolean;
  };
};

function summary(account: HealthAccount, overrideStatus?: string) {
  return {
    id: account.id,
    platform: account.platform,
    accountName: account.account_name,
    username: account.username,
    providerAccountId: account.provider_account_id,
    status: overrideStatus ?? account.status,
    scopes: normalizeSocialScopes(account.scopes),
    tokenExpiresAt: account.token_expires_at,
    refreshTokenExpiresAt: account.refresh_token_expires_at,
    hasRefreshToken: Boolean(account.refresh_token_encrypted),
  };
}

function authFailure(message: string) {
  return /authorization refresh failed|authorization has expired|refresh authorization has expired|no access token|invalid token|token was invalid|invalid_grant|unauthorized|forbidden|oauth session|session not found|session expired|invalid.*session/i.test(message);
}

type ProviderHealthJson = {
  error?: { code?: number | string; message?: string };
  error_description?: string;
  message?: string;
  data?: { user?: Record<string, unknown> | null; scopes?: unknown; is_valid?: boolean; expires_at?: unknown; [key: string]: unknown };
  [key: string]: unknown;
};

async function json(response: Response): Promise<ProviderHealthJson> {
  return response.json().catch(() => ({})) as Promise<ProviderHealthJson>;
}

async function refreshMetaGrantedScopes(account: HealthAccount, token: string) {
  if (account.platform !== "facebook" && account.platform !== "instagram") return null;
  if (account.platform === "instagram" && account.metadata?.connectionMethod === "instagram_login") return null;

  const appId = process.env.META_CLIENT_ID;
  const appSecret = process.env.META_CLIENT_SECRET;
  if (!appId || !appSecret) return null;

  try {
    const url = new URL("https://graph.facebook.com/v24.0/debug_token");
    url.searchParams.set("input_token", token);
    url.searchParams.set("access_token", appId + "|" + appSecret);

    const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(10000) });
    const payload = await json(response);
    const data = payload?.data && typeof payload.data === "object" && !Array.isArray(payload.data)
      ? payload.data as Record<string, unknown>
      : null;
    if (!response.ok || data?.is_valid !== true) return null;

    const scopes = normalizeSocialScopes(data.scopes);
    const admin = createAdminClient();
    const metadata = {
      ...(account.metadata ?? {}),
      metaTokenDebug: {
        checkedAt: new Date().toISOString(),
        isValid: true,
        appId: typeof data.app_id === "string" ? data.app_id : null,
        tokenType: typeof data.type === "string" ? data.type : null,
        expiresAt: typeof data.expires_at === "number" ? data.expires_at : null,
      },
    };

    const { error } = await admin
      .from("social_accounts")
      .update({
        scopes,
        metadata,
        updated_at: new Date().toISOString(),
      })
      .eq("id", account.id);
    if (error) return null;

    account.scopes = scopes;
    account.metadata = metadata;
    return scopes;
  } catch {
    return null;
  }
}

export async function checkSocialAccountProviderHealth(account: HealthAccount): Promise<SocialAccountHealthResult> {
  if (account.platform === "bluesky") {
    try {
      const oauthClient = await getBlueskyOAuthClient();
      const session = await oauthClient.restore(account.provider_account_id);
      const agent = new (await import("@atproto/api")).Agent(session);
      const profile = await agent.getProfile({ actor: account.provider_account_id });
      if (!profile.success) throw new Error("Unable to load Bluesky profile from the restored OAuth session.");

      const admin = createAdminClient();
      await admin
        .from("social_accounts")
        .update({
          status: "connected",
          last_error: null,
          updated_at: new Date().toISOString(),
        })
        .eq("id", account.id);

      return {
        account: summary(account, "connected"),
        provider: {
          ok: true,
          status: 200,
          profile: {
            did: profile.data.did ?? account.provider_account_id,
            handle: profile.data.handle ?? null,
          },
          error: null,
        },
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : "Bluesky OAuth session check failed.";
      const expired = authFailure(message);
      if (expired) {
        await markSocialAccountError(account.id, message, "expired");
      } else {
        const admin = createAdminClient();
        await admin
          .from("social_accounts")
          .update({ last_error: message.slice(0, 700), updated_at: new Date().toISOString() })
          .eq("id", account.id);
      }
      return {
        account: summary(account, expired ? "expired" : account.status),
        provider: {
          ok: false,
          status: null,
          error: message,
          needsReconnect: expired,
        },
      };
    }
  }

  if (!account.access_token_encrypted) {
    const message = "Social account has no access token.";
    await markSocialAccountError(account.id, message, "expired");
    return {
      account: summary(account, "expired"),
      provider: { ok: false, status: null, error: message, needsReconnect: true },
    };
  }

  try {
    const token = await getValidSocialAccessToken(account);
    await refreshMetaGrantedScopes(account, token);

    if (account.platform === "threads") {
      const url = new URL("https://graph.threads.com/me");
      url.searchParams.set("fields", "id,username,name");
      const response = await fetch(url, { headers: { Authorization: "Bearer " + token }, cache: "no-store", signal: AbortSignal.timeout(10000) });
      const data = await json(response);
      const revoked = !response.ok && (response.status === 401 || data?.error?.code === 190);
      if (revoked) {
        const message = typeof data?.error?.message === "string" ? data.error.message : "Threads authorization expired or was revoked.";
        await markSocialAccountError(account.id, "Threads authorization requires reconnecting: " + message.slice(0, 500), "expired");
      }
      return {
        account: summary(account, revoked ? "expired" : account.status),
        provider: {
          ok: response.ok, status: response.status,
          profile: response.ok ? data : null,
          error: response.ok ? null : data?.error ?? data,
          needsReconnect: revoked,
        },
      };
    }

    if (account.platform === "facebook") {
      const url = new URL(`https://graph.facebook.com/v24.0/${encodeURIComponent(account.provider_account_id)}`);
      url.searchParams.set("fields", "id,name");
      url.searchParams.set("access_token", token);
      const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(10000) });
      const data = await json(response);
      const permissionError = !response.ok && (response.status === 401 || data?.error?.code === 190 || data?.error?.code === 200);
      if (permissionError) {
        const message = typeof data?.error?.message === "string" ? data.error.message : "Meta rejected the Page access token.";
        await markSocialAccountError(account.id, "Facebook Page authorization requires reconnecting: " + message.slice(0, 500), "expired");
      }
      return {
        account: summary(account, permissionError ? "expired" : account.status),
        provider: {
          ok: response.ok,
          status: response.status,
          profile: response.ok ? { id: data.id ?? null, name: data.name ?? null } : null,
          error: response.ok ? null : data?.error ?? data,
          needsReconnect: permissionError,
        },
      };
    }

    if (account.platform === "instagram") {
      const direct = account.metadata?.connectionMethod === "instagram_login";
      const base = direct ? "https://graph.instagram.com/v24.0/me" : `https://graph.facebook.com/v24.0/${encodeURIComponent(account.provider_account_id)}`;
      const url = new URL(base);
      url.searchParams.set("fields", direct ? "user_id,username,account_type" : "id,username,name");
      url.searchParams.set("access_token", token);
      const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(10000) });
      const data = await json(response);
      const permissionError = !response.ok && (response.status === 401 || data?.error?.code === 190 || data?.error?.code === 200);
      if (permissionError) {
        const message = typeof data?.error?.message === "string" ? data.error.message : "Instagram authorization expired or was revoked.";
        await markSocialAccountError(account.id, "Instagram authorization requires reconnecting: " + message.slice(0, 500), "expired");
      }
      return {
        account: summary(account, permissionError ? "expired" : account.status),
        provider: {
          ok: response.ok,
          status: response.status,
          profile: response.ok ? data : null,
          error: response.ok ? null : data?.error ?? data,
          needsReconnect: permissionError,
        },
      };
    }

    if (account.platform === "x") {
      const response = await fetch("https://api.x.com/2/users/me?user.fields=id,name,username", {
        headers: { Authorization: "Bearer " + token },
        cache: "no-store",
        signal: AbortSignal.timeout(10000),
      });
      const data = await json(response);
      const revoked = response.status === 401;
      if (revoked) {
        await markSocialAccountError(account.id, "X authorization expired or was revoked.", "expired");
      }
      return {
        account: summary(account, revoked ? "expired" : account.status),
        provider: {
          ok: response.ok,
          status: response.status,
          profile: response.ok && data.data && typeof data.data === "object" ? data.data : null,
          error: response.ok ? null : data,
          needsReconnect: revoked,
        },
      };
    }

    if (account.platform === "linkedin") {
      const response = await fetch("https://api.linkedin.com/v2/userinfo", {
        headers: { Authorization: "Bearer " + token },
        cache: "no-store",
        signal: AbortSignal.timeout(10000),
      });
      const data = await json(response);
      const revoked = response.status === 401;
      if (revoked) {
        await markSocialAccountError(account.id, "LinkedIn authorization expired or was revoked.", "expired");
      }
      return {
        account: summary(account, revoked ? "expired" : account.status),
        provider: {
          ok: response.ok,
          status: response.status,
          profile: response.ok ? { sub: data.sub ?? null, name: data.name ?? null } : null,
          error: response.ok ? null : data,
          needsReconnect: revoked,
        },
      };
    }

    if (account.platform === "tiktok") {
      const response = await fetch("https://open.tiktokapis.com/v2/user/info/?fields=open_id,display_name", {
        headers: { Authorization: "Bearer " + token },
        cache: "no-store",
        signal: AbortSignal.timeout(10000),
      });
      const data = await json(response);
      const providerOk = response.ok && data?.error?.code === "ok" && Boolean(data?.data?.user);
      const revoked = response.status === 401 || data?.error?.code === "access_token_invalid";
      if (revoked) {
        await markSocialAccountError(account.id, "TikTok authorization expired or was revoked.", "expired");
      }
      return {
        account: summary(account, revoked ? "expired" : account.status),
        provider: {
          ok: providerOk,
          status: response.status,
          profile: providerOk ? data.data?.user ?? null : null,
          error: providerOk ? null : data?.error ?? data,
          needsReconnect: revoked,
        },
      };
    }

    return {
      account: summary(account),
      provider: { ok: true, status: null, error: null },
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Provider authorization check failed.";
    const expired = authFailure(message);

    if (expired) {
      try {
        await markSocialAccountError(account.id, message, "expired");
      } catch {
        // Health checks must still report provider failure if persistence fails.
      }
    } else {
      try {
        const admin = createAdminClient();
        await admin
          .from("social_accounts")
          .update({ last_error: message.slice(0, 700), updated_at: new Date().toISOString() })
          .eq("id", account.id);
      } catch {
        // Diagnostic persistence is best-effort.
      }
    }

    return {
      account: summary(account, expired ? "expired" : account.status),
      provider: {
        ok: false,
        status: null,
        error: message,
        needsReconnect: expired,
      },
    };
  }
}
