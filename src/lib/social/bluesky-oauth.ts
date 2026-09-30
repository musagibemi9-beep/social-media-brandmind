import "server-only";

import { JoseKey } from "@atproto/jwk-jose";
import { NodeOAuthClient, type Session } from "@atproto/oauth-client-node";
import { createClient } from "@/lib/supabase/server";

const baseUrl = (process.env.NEXT_PUBLIC_APP_URL ?? "").replace(/\/$/, "");

function requireBaseUrl() {
  if (!baseUrl) throw new Error("NEXT_PUBLIC_APP_URL is required for Bluesky OAuth.");
  return baseUrl;
}

function requirePrivateKey() {
  const value = process.env.BLUESKY_OAUTH_PRIVATE_KEY;
  if (!value) throw new Error("BLUESKY_OAUTH_PRIVATE_KEY is not configured.");
  return value;
}

export const BLUESKY_OAUTH_SCOPE = "atproto";

export function getBlueskyClientMetadata() {
  const url = requireBaseUrl();
  return {
    client_id: url + "/api/social/oauth/bluesky/client-metadata.json",
    client_name: "BrandMind",
    client_uri: url,
    redirect_uris: [url + "/api/social/oauth/bluesky/callback"],
    scope: BLUESKY_OAUTH_SCOPE,
    grant_types: ["authorization_code", "refresh_token"],
    response_types: ["code"],
    application_type: "web",
    token_endpoint_auth_method: "private_key_jwt",
    token_endpoint_auth_signing_alg: "ES256",
    dpop_bound_access_tokens: true,
    jwks_uri: url + "/api/social/oauth/bluesky/jwks.json",
  } as const;
}

type StoredState = Record<string, unknown> & { dpopKey?: Record<string, unknown> };
type StoredSession = Record<string, unknown> & { dpopKey?: Record<string, unknown> };

async function restoreState(value: StoredState) {
  if (!value.dpopKey) return undefined;
  return { ...value, dpopKey: await JoseKey.fromJWK(value.dpopKey) } as never;
}

async function restoreSession(value: StoredSession) {
  if (!value.dpopKey) return undefined;
  return { ...value, dpopKey: await JoseKey.fromJWK(value.dpopKey) } as unknown as Session;
}

export async function getBlueskyOAuthClient() {
  const supabase = await createClient();
  const privateKey = await JoseKey.fromImportable(requirePrivateKey(), "brandmind-1");

  return new NodeOAuthClient({
    clientMetadata: getBlueskyClientMetadata(),
    keyset: [privateKey],
    stateStore: {
      async set(key, state) {
        const serialized = { ...state, dpopKey: state.dpopKey.privateJwk };
        await supabase.from("bluesky_oauth_states").upsert({ id: key, state: serialized }, { onConflict: "id" });
      },
      async get(key) {
        const { data } = await supabase.from("bluesky_oauth_states").select("state").eq("id", key).maybeSingle();
        return data?.state ? await restoreState(data.state as StoredState) : undefined;
      },
      async del(key) {
        await supabase.from("bluesky_oauth_states").delete().eq("id", key);
      },
    },
    sessionStore: {
      async set(sub, session) {
        const serialized = { ...session, dpopKey: session.dpopKey.privateJwk };
        await supabase.from("bluesky_oauth_sessions").upsert({ did: sub, session: serialized, updated_at: new Date().toISOString() }, { onConflict: "did" });
      },
      async get(sub) {
        const { data } = await supabase.from("bluesky_oauth_sessions").select("session").eq("did", sub).maybeSingle();
        return data?.session ? await restoreSession(data.session as StoredSession) : undefined;
      },
      async del(sub) {
        await supabase.from("bluesky_oauth_sessions").delete().eq("did", sub);
      },
    },
  });
}
