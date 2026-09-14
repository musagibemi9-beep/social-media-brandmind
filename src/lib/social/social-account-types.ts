export const SOCIAL_PLATFORMS = ["facebook", "instagram", "linkedin", "bluesky"] as const;
export type SocialPlatform = (typeof SOCIAL_PLATFORMS)[number];

export type SocialAccountStatus = "connected" | "expired" | "revoked" | "error" | "disconnected";

export interface SocialAccountSummary {
  id: string;
  platform: SocialPlatform;
  providerAccountId: string;
  accountName: string | null;
  username: string | null;
  profileUrl: string | null;
  status: SocialAccountStatus;
  tokenExpiresAt: string | null;
  scopes: string[];
  lastError: string | null;
  createdAt: string;
  updatedAt: string;
}
