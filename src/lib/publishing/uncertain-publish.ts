// Provider timeouts and transport failures have ambiguous outcomes.
// We must not queue or advise a blind retry when a post might already exist.
export function isUncertainPublishFailure(error: unknown): boolean {
  if (!error || typeof error !== "object") return true;
  const value = error as {
    status?: unknown;
    providerResponse?: { code?: unknown } | null;
  };
  const status = typeof value.status === "number" ? value.status : null;
  const code = value.providerResponse && typeof value.providerResponse === "object"
    ? value.providerResponse.code : null;
  // Local validation/authorization rejection is definitive.
  if (code === "BRAND_MISMATCH" || code === "ACCOUNT_INACTIVE") return false;
  // Explicit provider 4xx rejections are definitive except where the provider
  // might have accepted the request (timeout, conflict, rate-limit uncertainty).
  if (status !== null && status >= 400 && status < 500 && ![408, 409, 425, 429].includes(status)) {
    return false;
  }
  return true;
}

export const UNCONFIRMED_PUBLISHING_MESSAGE =
  "Publication could not be confirmed. Check the social platform and publishing history before any manual retry.";
