import "server-only";

import { JoseKey } from "@atproto/jwk-jose";
import { NodeOAuthClient, type NodeSavedSession, type NodeSavedState } from "@atproto/oauth-client-node";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";

const CANONICAL_PRODUCTION_URL = "https://social-media-brandmind.vercel.app";
const baseUrl =
  process.env.NODE_ENV === "production"
    ? CANONICAL_PRODUCTION_URL
    : (process.env.NEXT_PUBLIC_APP_URL ?? "").replace(/\/$/, "");

function requireBaseUrl() {
  if (!baseUrl) throw new Error("NEXT_PUBLIC_APP_URL is required for Bluesky OAuth.");
  return baseUrl;
}

function requirePrivateKey() {
  const value = process.env.BLUESKY_OAUTH_PRIVATE_KEY;
  if (!value) throw new Error("BLUESKY_OAUTH_PRIVATE_KEY is not configured.");
  return value.trim();
}

async function loadPrivateKey(rawKey: string) {
  const normalized = rawKey
    .replace(/^["']|["']$/g, "")
    .replace(/\\n/g, "\n")
    .trim();

  try {
    if (normalized.startsWith("{")) {
      const jwk = JSON.parse(normalized) as Record<string, unknown>;
      return await JoseKey.fromJWK(jwk);
    }

    return await JoseKey.fromImportable(normalized, "brandmind-1");
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown key parsing error.";
    throw new Error(
      `BLUESKY_OAUTH_PRIVATE_KEY could not be parsed. Use an ES256 private JWK or PKCS#8 PEM. SDK error: ${message}`,
    );
  }
}

export const BLUESKY_PROFILE_SCOPE =
  "rpc:app.bsky.actor.getProfile?aud=did:web:api.bsky.app#bsky_appview";
export const BLUESKY_POST_SCOPE =
  "repo:app.bsky.feed.post?action=create";
export const BLUESKY_BLOB_SCOPE = "blob:*/*";
export const BLUESKY_OAUTH_SCOPE = [
  "atproto",
  BLUESKY_PROFILE_SCOPE,
  BLUESKY_POST_SCOPE,
  BLUESKY_BLOB_SCOPE,
].join(" ");

export function getBlueskyClientMetadata() {
  const url = requireBaseUrl();
  return {
    client_id: url + "/api/social/oauth/bluesky/client-metadata.json",
    client_name: "BrandMind",
    client_uri: url,
    redirect_uris: [url + "/api/social/oauth/bluesky/callback"] as [string, ...string[]],
    scope: BLUESKY_OAUTH_SCOPE,
    grant_types: ["authorization_code", "refresh_token"] as ["authorization_code", "refresh_token"],
    response_types: ["code"] as ["code"],
    application_type: "web",
    token_endpoint_auth_method: "private_key_jwt",
    token_endpoint_auth_signing_alg: "ES256",
    dpop_bound_access_tokens: true,
    jwks_uri: url + "/api/social/oauth/bluesky/jwks.json",
  } as const;
}

function requireSupabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceRoleKey) {
    throw new Error("Supabase service role configuration is required for Bluesky OAuth.");
  }

  return createSupabaseClient(url, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

function formatStoreError(operation: string, error: { message: string; code?: string | null }) {
  return new Error(
    `Bluesky OAuth ${operation} store failed: ${error.message}${error.code ? ` (code ${error.code})` : ""}`,
  );
}

export async function getBlueskyOAuthClient() {
  const supabase = requireSupabaseAdmin();
  const privateKey = await loadPrivateKey(requirePrivateKey());

  return new NodeOAuthClient({
    clientMetadata: getBlueskyClientMetadata(),
    keyset: [privateKey],

    stateStore: {
      async set(key, state) {
        const { error } = await supabase
          .from("bluesky_oauth_states")
          .upsert(
            {
              id: key,
              state: state as unknown as Record<string, unknown>,
              expires_at: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
            },
            { onConflict: "id" },
          );

        if (error) throw formatStoreError("state write", error);
      },

      async get(key): Promise<NodeSavedState | undefined> {
        const { data, error } = await supabase
          .from("bluesky_oauth_states")
          .select("state")
          .eq("id", key)
          .maybeSingle();

        if (error) throw formatStoreError("state read", error);
        return data?.state ? (data.state as unknown as NodeSavedState) : undefined;
      },

      async del(key) {
        const { error } = await supabase
          .from("bluesky_oauth_states")
          .delete()
          .eq("id", key);

        if (error) throw formatStoreError("state delete", error);
      },
    },

    sessionStore: {
      async set(sub, session) {
        const { error } = await supabase
          .from("bluesky_oauth_sessions")
          .upsert(
            {
              did: sub,
              session: session as unknown as Record<string, unknown>,
              updated_at: new Date().toISOString(),
            },
            { onConflict: "did" },
          );

        if (error) throw formatStoreError("session write", error);
      },

      async get(sub): Promise<NodeSavedSession | undefined> {
        const { data, error } = await supabase
          .from("bluesky_oauth_sessions")
          .select("session")
          .eq("did", sub)
          .maybeSingle();

        if (error) throw formatStoreError("session read", error);
        return data?.session ? (data.session as unknown as NodeSavedSession) : undefined;
      },

      async del(sub) {
        const { error } = await supabase
          .from("bluesky_oauth_sessions")
          .delete()
          .eq("did", sub);

        if (error) throw formatStoreError("session delete", error);
      },
    },
  });
}
