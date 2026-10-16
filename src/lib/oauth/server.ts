import "server-only";
import { createHash, createHmac, randomBytes, timingSafeEqual } from "crypto";

const ACCESS_TOKEN_TTL_SECONDS = 3600;
const REFRESH_TOKEN_TTL_SECONDS = 60 * 60 * 24 * 30;

function secret() {
  const value = process.env.BRANDMIND_OAUTH_SECRET;
  if (!value) throw new Error("BRANDMIND_OAUTH_SECRET is not configured.");
  if (process.env.NODE_ENV === "production" && value === process.env.BRANDMIND_MCP_DEV_TOKEN) {
    throw new Error("BRANDMIND_OAUTH_SECRET must be independent of the developer token in production.");
  }
  return value;
}

function signPayload(payload: Record<string, unknown>) {
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const signature = createHmac("sha256", secret()).update(encoded).digest("base64url");
  return encoded + "." + signature;
}

function verifyPayload<T extends Record<string, unknown>>(token: string): T | null {
  const [encoded, signature] = token.split(".");
  if (!encoded || !signature) return null;
  const expected = createHmac("sha256", secret()).update(encoded).digest("base64url");
  const provided = Buffer.from(signature, "base64url");
  const expectedBytes = Buffer.from(expected, "base64url");
  if (provided.length !== expectedBytes.length || !timingSafeEqual(provided, expectedBytes)) return null;
  try {
    const payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as T;
    const now = Math.floor(Date.now() / 1000);
    if (typeof payload.exp !== "number" || payload.exp <= now) return null;
    if (typeof payload.iat !== "number" || payload.iat > now + 60) return null;
    if (typeof payload.sub !== "string" || !payload.sub) return null;
    if (typeof payload.aud !== "string" || !payload.aud) return null;
    return payload;
  } catch {
    return null;
  }
}

export function hashAuthorizationCode(code: string) {
  return createHash("sha256").update(code).digest("hex");
}

export function createAuthorizationCode(input: {
  clientId: string;
  redirectUri: string;
  userId: string;
  scope: string;
  resource: string;
  codeChallenge: string;
}) {
  const code = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString();
  return {
    code,
    codeHash: hashAuthorizationCode(code),
    record: {
      client_id: input.clientId,
      redirect_uri: input.redirectUri,
      user_id: input.userId,
      scope: input.scope,
      resource: input.resource,
      code_challenge: input.codeChallenge,
      code_challenge_method: "S256",
      expires_at: expiresAt,
    },
  };
}

export function createAccessToken(input: { userId: string; scope: string; resource: string }) {
  const now = Math.floor(Date.now() / 1000);
  return {
    accessToken: signPayload({
      typ: "access",
      sub: input.userId,
      scope: input.scope,
      aud: input.resource,
      iat: now,
      exp: now + ACCESS_TOKEN_TTL_SECONDS,
    }),
    expiresIn: ACCESS_TOKEN_TTL_SECONDS,
  };
}

export function createRefreshToken(input: { userId: string; scope: string; resource: string }) {
  const now = Math.floor(Date.now() / 1000);
  return signPayload({
    typ: "refresh",
    sub: input.userId,
    scope: input.scope,
    aud: input.resource,
    iat: now,
    exp: now + REFRESH_TOKEN_TTL_SECONDS,
  });
}

export function verifyAccessToken(token: string, resource: string) {
  const payload = verifyPayload<{
    typ?: string;
    sub?: string;
    scope?: string;
    aud?: string;
  }>(token);
  if (!payload || payload.typ !== "access" || !payload.sub || payload.aud !== resource) return null;
  return { userId: payload.sub, scopes: new Set((payload.scope || "").split(" ").filter(Boolean)) };
}

export function verifyRefreshToken(token: string, resource: string) {
  const payload = verifyPayload<{ typ?: string; sub?: string; scope?: string; aud?: string }>(token);
  if (!payload || payload.typ !== "refresh" || !payload.sub || payload.aud !== resource) return null;
  return { userId: payload.sub, scope: payload.scope || "" };
}
