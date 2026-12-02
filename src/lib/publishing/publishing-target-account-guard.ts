export type PublishingAccountGuardInput = {
  contentBrandId: string | null | undefined;
  accountBrandId: string | null | undefined;
  accountStatus: string | null | undefined;
  brandStatus?: string | null | undefined;
  metadata: Record<string, unknown> | null | undefined;
  tokenExpiresAt?: string | null | undefined;
  hasRefreshToken?: boolean | undefined;
  refreshTokenExpiresAt?: string | null | undefined;
  nowMs?: number | undefined;
};

export function validatePublishingAccountGuard(input: PublishingAccountGuardInput):
  { valid: true } | { valid: false; code: "BRAND_MISMATCH" | "ACCOUNT_INACTIVE"; message: string } {
  if (!input.contentBrandId || !input.accountBrandId || input.contentBrandId !== input.accountBrandId) {
    return {
      valid: false,
      code: "BRAND_MISMATCH",
      message: "The selected social account does not belong to this content brand. Select an authorized destination for the brand.",
    };
  }
  if (input.brandStatus === "archived") {
    return {
      valid: false,
      code: "ACCOUNT_INACTIVE",
      message: "This brand has been archived. Restore the brand before publishing scheduled destinations.",
    };
  }
  if (input.accountStatus !== "connected" || input.metadata?.brandmindArchived === true) {
    return {
      valid: false,
      code: "ACCOUNT_INACTIVE",
      message: "This social account is no longer available for publishing. Reconnect or choose a currently connected destination.",
    };
  }
  const nowMs = input.nowMs ?? Date.now();
  const accessExpMs = input.tokenExpiresAt ? Date.parse(input.tokenExpiresAt) : NaN;
  if (Number.isFinite(accessExpMs) && accessExpMs <= nowMs) {
    const refreshExpMs = input.refreshTokenExpiresAt ? Date.parse(input.refreshTokenExpiresAt) : NaN;
    const canRefresh = Boolean(input.hasRefreshToken) && (!Number.isFinite(refreshExpMs) || refreshExpMs > nowMs);
    if (!canRefresh) {
      return {
        valid: false,
        code: "ACCOUNT_INACTIVE",
        message: "This social account authorization has expired. Reconnect the account before publishing.",
      };
    }
  }
  return { valid: true };
}
