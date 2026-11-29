import { getRecordedRetryBlock } from "./uncertain-publish";

export type PublishingRecoveryAction =
  | "retry_publish"
  | "reconnect_account"
  | "inspect_stuck_publish"
  | "wait";

export type PublishingAuthorizationInput = {
  accountStatus?: string | null;
  tokenExpiresAt?: string | null;
  hasRefreshToken?: boolean;
  refreshTokenExpiresAt?: string | null;
};

export type PublishingRecoveryInput = PublishingAuthorizationInput & {
  targetStatus: string;
  providerPostId?: string | null;
  publishedAt?: string | null;
  lastError?: string | null;
  targetUpdatedAt?: string | null;
};

export type PublishingRecoveryGuidance = {
  action: PublishingRecoveryAction;
  reason: string;
  requiresUserApproval: boolean;
};

const UNUSABLE_ACCOUNT_STATES = new Set([
  "expired",
  "revoked",
  "error",
  "disconnected",
]);

export function getPublishingAuthorizationHealth(
  input: PublishingAuthorizationInput,
  nowMs = Date.now(),
): { usable: boolean; reason: string | null } {
  const accountStatus = input.accountStatus ?? null;

  if (!accountStatus || UNUSABLE_ACCOUNT_STATES.has(accountStatus)) {
    return {
      usable: false,
      reason: "The destination authorization is not currently usable. Reconnect the social account before continuing.",
    };
  }

  const tokenExpiresAtMs = input.tokenExpiresAt
    ? new Date(input.tokenExpiresAt).getTime()
    : null;
  const refreshTokenExpiresAtMs = input.refreshTokenExpiresAt
    ? new Date(input.refreshTokenExpiresAt).getTime()
    : null;
  const accessTokenExpired =
    tokenExpiresAtMs !== null &&
    Number.isFinite(tokenExpiresAtMs) &&
    tokenExpiresAtMs <= nowMs;
  const refreshTokenExpired =
    refreshTokenExpiresAtMs !== null &&
    Number.isFinite(refreshTokenExpiresAtMs) &&
    refreshTokenExpiresAtMs <= nowMs;
  const canRefresh = Boolean(input.hasRefreshToken) && !refreshTokenExpired;

  if (accessTokenExpired && !canRefresh) {
    return {
      usable: false,
      reason: "The destination authorization has expired and cannot be refreshed. Reconnect the social account before continuing.",
    };
  }

  return { usable: true, reason: null };
}

export function getPublishingRecoveryGuidance(
  input: PublishingRecoveryInput,
  nowMs = Date.now(),
): PublishingRecoveryGuidance {
  if (input.targetStatus === "failed") {
    const reason = getRecordedRetryBlock(input);
    if (reason) return { action: "inspect_stuck_publish", reason, requiresUserApproval: false };
  }
  if (input.targetStatus === "needs_review") {
    return {
      action: "inspect_stuck_publish",
      reason: "This destination timed out or remained uncertain after submission and requires manual platform verification before any retry.",
      requiresUserApproval: false,
    };
  }
  const authorization = getPublishingAuthorizationHealth(input, nowMs);
  if (!authorization.usable) {
    return {
      action: "reconnect_account",
      reason: authorization.reason ?? "Reconnect the social account before retrying.",
      requiresUserApproval: false,
    };
  }

  if (input.targetStatus === "failed") {
    return {
      action: "retry_publish",
      reason: "The destination is connected now. Review the previous provider error, then retry only with user approval.",
      requiresUserApproval: true,
    };
  }

  if (input.targetStatus === "publishing") {
    const updatedAtMs = input.targetUpdatedAt
      ? new Date(input.targetUpdatedAt).getTime()
      : 0;
    const stuck =
      Number.isFinite(updatedAtMs) &&
      updatedAtMs > 0 &&
      nowMs - updatedAtMs > 10 * 60 * 1000;

    if (stuck) {
      return {
        action: "inspect_stuck_publish",
        reason: "This destination has remained in publishing for more than 10 minutes and should be inspected before retrying.",
        requiresUserApproval: false,
      };
    }

    return {
      action: "wait",
      reason: "This destination is still processing.",
      requiresUserApproval: false,
    };
  }

  return {
    action: "wait",
    reason: "No recovery action is required for this destination right now.",
    requiresUserApproval: false,
  };
}
