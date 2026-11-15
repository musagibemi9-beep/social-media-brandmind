export function normalizeSocialScopes(value: unknown): string[] {
  const source = Array.isArray(value) ? value : typeof value === "string" ? [value] : [];
  return [...new Set(source.flatMap((item) =>
    typeof item === "string"
      ? item.split(/[\s,]+/).map((scope) => scope.trim()).filter(Boolean)
      : []
  ))];
}

export function inferAnalyticsPermissionState(
  platform: string,
  value: unknown,
  options?: { linkedinPostAnalyticsEnabled?: boolean },
) {
  const scopes = normalizeSocialScopes(value);
  if (platform === "facebook" && !scopes.includes("pages_read_engagement")) {
    return {
      status: "permission_required" as const,
      message: "Facebook analytics permission pages_read_engagement is not present on this connection.",
    };
  }
  if (platform === "linkedin" && options?.linkedinPostAnalyticsEnabled === false) {
    return {
      status: "unsupported" as const,
      message: "LinkedIn post analytics is not enabled for this BrandMind deployment. It requires LinkedIn Community Management API access before the analytics permission can be requested.",
    };
  }
  if (platform === "linkedin" && !scopes.includes("r_member_postAnalytics")) {
    return { status: "permission_required" as const, message: "LinkedIn analytics permission is not present on this connection." };
  }
  if (platform === "youtube") {
    return { status: "unsupported" as const,
      message: "YouTube analytics is not available in BrandMind yet. Channel connection does not grant analytics access." };
  }
  if (platform === "tiktok" && !scopes.includes("video.list")) {
    return { status: "permission_required" as const, message: "TikTok video analytics permission is not present on this connection." };
  }
  return { status: "unchecked" as const, message: null };
}
