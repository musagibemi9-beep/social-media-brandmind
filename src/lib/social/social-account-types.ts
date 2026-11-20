export const SOCIAL_PLATFORMS = ["facebook", "instagram", "linkedin", "x", "bluesky", "tiktok", "threads", "youtube", "pinterest", "google_business"] as const;
export type SocialPlatform = (typeof SOCIAL_PLATFORMS)[number];
export type SocialAccountStatus = "connected" | "expired" | "revoked" | "error" | "disconnected";
export type SocialAnalyticsStatus = "ready" | "permission_required" | "error" | "unsupported" | "unchecked";
export interface SocialAccountSummary {
  id: string; platform: SocialPlatform; providerAccountId: string; accountName: string | null; username: string | null;
  profileUrl: string | null; status: SocialAccountStatus; tokenExpiresAt: string | null; scopes: string[];
  lastError: string | null;
  analyticsStatus: SocialAnalyticsStatus;
  analyticsMessage: string | null;
  analyticsLastCheckedAt: string | null;
  analyticsLastSuccessfulSyncAt: string | null;
  createdAt: string; updatedAt: string;
}
