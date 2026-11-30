import "server-only";

import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export const TIKTOK_OAUTH_SCOPES = ["user.info.basic", "video.publish", "video.list"] as const;

function secret() {
  const value = process.env.TIKTOK_CLIENT_SECRET;
  if (!value) throw new Error("TikTok OAuth is not configured. Add TIKTOK_CLIENT_SECRET.");
  return value;
}

export function requireTikTokClient() {
  const clientKey = process.env.TIKTOK_CLIENT_KEY;
  if (!clientKey || !secret()) {
    throw new Error("TikTok OAuth is not configured. Add TIKTOK_CLIENT_KEY and TIKTOK_CLIENT_SECRET.");
  }
  return {
    clientKey,
    clientSecret: secret(),
    authorizationUrl: "https://www.tiktok.com/v2/auth/authorize/",
    tokenUrl: "https://open.tiktokapis.com/v2/oauth/token/",
  };
}

export function createTikTokState(brandId: string, userId: string) {
  const payload = Buffer.from(JSON.stringify({
    brandId,
    userId,
    nonce: randomBytes(24).toString("base64url"),
    createdAt: Date.now(),
  }), "utf8").toString("base64url");
  const signature = createHmac("sha256", secret()).update(payload).digest("base64url");
  return payload + "." + signature;
}

export function verifyTikTokState(value: string) {
  const [payload, signature] = value.split(".");
  if (!payload || !signature) throw new Error("Invalid TikTok OAuth state.");

  const expected = createHmac("sha256", secret()).update(payload).digest("base64url");
  const left = Buffer.from(signature);
  const right = Buffer.from(expected);
  if (left.length !== right.length || !timingSafeEqual(left, right)) {
    throw new Error("Invalid TikTok OAuth state.");
  }

  const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as {
    brandId?: string;
    userId?: string;
    createdAt?: number;
  };

  if (!data.brandId || !data.userId || !Number.isFinite(data.createdAt) || !data.createdAt || data.createdAt > Date.now() || Date.now() - data.createdAt > 10 * 60 * 1000) {
    throw new Error("TikTok OAuth state has expired.");
  }

  return { brandId: data.brandId, userId: data.userId };
}

export function getTikTokRedirectUri(request: Request) {
  const origin = new URL(request.url).origin;
  // Preserve host-only OAuth session cookies on both verified production domains.
  const approvedOrigins = ["https://arstarcom.vercel.app", "https://social-media-brandmind.vercel.app"];
  const base = approvedOrigins.includes(origin) ? origin : (process.env.NEXT_PUBLIC_APP_URL || origin).replace(/\/$/, "");
  return base + "/api/social/oauth/tiktok/callback";
}

export async function exchangeTikTokCode(code: string, redirectUri: string) {
  const config = requireTikTokClient();
  const body = new URLSearchParams({
    client_key: config.clientKey,
    client_secret: config.clientSecret,
    code,
    grant_type: "authorization_code",
    redirect_uri: redirectUri,
  });

  const response = await fetch(config.tokenUrl, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
  });
  const data = await response.json().catch(() => ({})) as Record<string, unknown>;
  if (!response.ok || typeof data.access_token !== "string" || typeof data.open_id !== "string") {
    throw new Error(typeof data.error_description === "string" ? data.error_description : "TikTok authorization failed.");
  }
  return data;
}

export async function fetchTikTokUser(accessToken: string) {
  const response = await fetch(
    "https://open.tiktokapis.com/v2/user/info/?fields=open_id,avatar_url,display_name",
    { headers: { Authorization: "Bearer " + accessToken }, cache: "no-store", signal: AbortSignal.timeout(15000) },
  );
  const data = await response.json().catch(() => ({})) as {
    error?: { code?: string; message?: string };
    data?: { user?: { open_id: string; avatar_url?: string; display_name?: string } };
  };
  if (!response.ok || data?.error?.code !== "ok" || !data?.data?.user) {
    throw new Error(typeof data?.error?.message === "string" ? data.error.message : "Unable to load TikTok profile.");
  }
  return data.data.user as {
    open_id: string;
    avatar_url?: string;
    display_name?: string;
  };
}

export async function fetchTikTokCreatorInfo(accessToken: string) {
  const response = await fetch("https://open.tiktokapis.com/v2/post/publish/creator_info/query/", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + accessToken,
      "Content-Type": "application/json; charset=UTF-8",
    },
    body: "{}",
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
  });
  const data = await response.json().catch(() => ({})) as {
    error?: { code?: string; message?: string };
    data?: {
      creator_username?: string;
      creator_nickname?: string;
      privacy_level_options?: string[];
      comment_disabled?: boolean;
      duet_disabled?: boolean;
      stitch_disabled?: boolean;
      max_video_post_duration_sec?: number;
    };
  };
  if (!response.ok || data?.error?.code !== "ok" || !data?.data) {
    throw new Error(typeof data?.error?.message === "string"
      ? data.error.message
      : "TikTok Direct Post is not authorized for this account.");
  }
  return data.data as {
    creator_username?: string;
    creator_nickname?: string;
    privacy_level_options?: string[];
    comment_disabled?: boolean;
    duet_disabled?: boolean;
    stitch_disabled?: boolean;
    max_video_post_duration_sec?: number;
  };
}
