export function normalizeSocialScopes(value: unknown): string[] {
  const source = Array.isArray(value) ? value : typeof value === "string" ? [value] : [];
  return [...new Set(source.flatMap((item) =>
    typeof item === "string"
      ? item.split(/[\s,]+/).map((scope) => scope.trim()).filter(Boolean)
      : []
  ))];
}

export function inferAnalyticsPermissionState(platform: string, value: unknown) {
  const scopes = normalizeSocialScopes(value);
  if (platform === "linkedin" && !scopes.includes("r_member_postAnalytics")) {
    return { status: "permission_required" as const, message: "LinkedIn analytics permission is not present on this connection." };
  }
  if (platform === "tiktok" && !scopes.includes("video.list")) {
    return { status: "permission_required" as const, message: "TikTok video analytics permission is not present on this connection." };
  }
  return { status: "unchecked" as const, message: null };
}
