import "server-only";

import { createHash, randomBytes, randomUUID } from "node:crypto";
import type { SocialPlatform } from "./social-account-types";

export interface SocialOAuthState {
  id: string;
  state: string;
  brandId: string;
  userId: string;
  provider: SocialPlatform;
  redirectUri: string;
  codeVerifier: string | null;
  expiresAt: string;
}

export function createOAuthState(): string {
  return randomBytes(32).toString("base64url");
}

export function createOAuthStateId(): string {
  return randomUUID();
}

export function createPKCEVerifier(): string {
  return randomBytes(48).toString("base64url");
}

export function createPKCEChallenge(verifier: string): string {
  return createHash("sha256").update(verifier).digest("base64url");
}

export function getProviderConfig(provider: SocialPlatform) {
  const configs: Record<SocialPlatform, { clientId?: string; clientSecret?: string; configId?: string; authorizationUrl?: string; tokenUrl?: string }> = {
    facebook: {
      clientId: process.env.META_CLIENT_ID,
      clientSecret: process.env.META_CLIENT_SECRET,
      configId: process.env.META_BUSINESS_LOGIN_CONFIG_ID,
      authorizationUrl: "https://www.facebook.com/v24.0/dialog/oauth",
      tokenUrl: "https://graph.facebook.com/v24.0/oauth/access_token",
    },
    instagram: {
      clientId: process.env.META_CLIENT_ID,
      clientSecret: process.env.META_CLIENT_SECRET,
      configId: process.env.META_BUSINESS_LOGIN_CONFIG_ID,
      authorizationUrl: "https://www.facebook.com/v24.0/dialog/oauth",
      tokenUrl: "https://graph.facebook.com/v24.0/oauth/access_token",
    },
    linkedin: {
      clientId: process.env.LINKEDIN_CLIENT_ID,
      clientSecret: process.env.LINKEDIN_CLIENT_SECRET,
      authorizationUrl: "https://www.linkedin.com/oauth/v2/authorization",
      tokenUrl: "https://www.linkedin.com/oauth/v2/accessToken",
    },
    x: {
      clientId: process.env.X_CLIENT_ID,
      clientSecret: process.env.X_CLIENT_SECRET,
      authorizationUrl: "https://x.com/i/oauth2/authorize",
      tokenUrl: "https://api.x.com/2/oauth2/token",
    },
    bluesky: {
      clientId: process.env.BLUESKY_CLIENT_ID,
      clientSecret: process.env.BLUESKY_CLIENT_SECRET,
    },
    threads: {
      clientId: process.env.THREADS_APP_ID,
      clientSecret: process.env.THREADS_APP_SECRET,
      authorizationUrl: "https://www.threads.com/oauth/authorize",
      tokenUrl: "https://graph.threads.com/oauth/access_token",
    },
    youtube: {
      clientId: process.env.YOUTUBE_CLIENT_ID,
      clientSecret: process.env.YOUTUBE_CLIENT_SECRET,
      authorizationUrl: "https://accounts.google.com/o/oauth2/v2/auth",
      tokenUrl: "https://oauth2.googleapis.com/token",
    },
    google_business: {
      clientId: process.env.GOOGLE_BUSINESS_CLIENT_ID,
      clientSecret: process.env.GOOGLE_BUSINESS_CLIENT_SECRET,
      authorizationUrl: "https://accounts.google.com/o/oauth2/v2/auth",
      tokenUrl: "https://oauth2.googleapis.com/token",
    },
    pinterest: {
      clientId: process.env.PINTEREST_APP_ID,
      clientSecret: process.env.PINTEREST_APP_SECRET,
      authorizationUrl: "https://www.pinterest.com/oauth/",
      tokenUrl: "https://api.pinterest.com/v5/oauth/token",
    },
    tiktok: {
      clientId: process.env.TIKTOK_CLIENT_KEY,
      clientSecret: process.env.TIKTOK_CLIENT_SECRET,
      authorizationUrl: "https://www.tiktok.com/v2/auth/authorize/",
      tokenUrl: "https://open.tiktokapis.com/v2/oauth/token/",
    },
  };
  return configs[provider];
}

export function getInstagramDirectProviderConfig() {
  return {
    clientId: process.env.META_INSTAGRAM_CLIENT_ID,
    clientSecret: process.env.META_INSTAGRAM_CLIENT_SECRET,
    authorizationUrl: "https://www.instagram.com/oauth/authorize",
    tokenUrl: "https://api.instagram.com/oauth/access_token",
  };
}

export function requireInstagramDirectProvider() {
  const config = getInstagramDirectProviderConfig();
  if (!config.clientId || !config.clientSecret) {
    throw new Error("Direct Instagram Login is not configured. Add META_INSTAGRAM_CLIENT_ID and META_INSTAGRAM_CLIENT_SECRET.");
  }
  return config as { clientId: string; clientSecret: string; authorizationUrl: string; tokenUrl: string };
}

export function requireProviderClient(provider: SocialPlatform) {
  const config = getProviderConfig(provider);
  if (provider === "bluesky") throw new Error("Bluesky OAuth is not enabled in this release.");
  if (!config.clientId || !config.clientSecret || !config.authorizationUrl || !config.tokenUrl) {
    throw new Error(provider + " OAuth is not configured.");
  }
  if ((provider === "facebook" || provider === "instagram") && !config.configId) {
    throw new Error("Meta Facebook Login for Business configuration is not configured.");
  }
  return config as { clientId: string; clientSecret: string; configId?: string; authorizationUrl: string; tokenUrl: string };
}

export function getOAuthRedirectBaseUrl(request: Request): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "");
  if (configured) return configured;
  return new URL(request.url).origin;
}
