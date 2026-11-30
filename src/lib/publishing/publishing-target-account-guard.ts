export type PublishingAccountGuardInput = {
  contentBrandId: string | null | undefined;
  accountBrandId: string | null | undefined;
  accountStatus: string | null | undefined;
  brandStatus?: string | null | undefined;
  metadata: Record<string, unknown> | null | undefined;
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
  return { valid: true };
}
