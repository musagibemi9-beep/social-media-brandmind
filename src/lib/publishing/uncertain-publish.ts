// Provider timeouts and transport failures have ambiguous outcomes.
// We must not queue or advise a blind retry when a post might already exist.
export function isUncertainPublishFailure(error: unknown): boolean {
  if (!error || typeof error !== "object") return true;
  const value = error as {
    status?: unknown;
    providerResponse?: { code?: unknown; preSubmit?: unknown } | null;
  };
  const status = typeof value.status === "number" ? value.status : null;
  const code = value.providerResponse && typeof value.providerResponse === "object"
    ? value.providerResponse.code : null;
  const preSubmit = value.providerResponse && typeof value.providerResponse === "object"
    ? value.providerResponse.preSubmit === true : false;
  // Local validation/authorization rejection or a provable pre-submit abort is definitive.
  if (preSubmit || code === "BRAND_MISMATCH" || code === "ACCOUNT_INACTIVE") return false;
  // Explicit provider 4xx rejections are definitive except where the provider
  // might have accepted the request (timeout, conflict, rate-limit uncertainty).
  if (status !== null && status >= 400 && status < 500 && ![408, 409, 425, 429].includes(status)) {
    return false;
  }
  return true;
}

export const UNCONFIRMED_PUBLISHING_MESSAGE =
  "Publication could not be confirmed. Check the social platform and publishing history before any manual retry.";

/** Protect legacy failed records that may already have reached the provider.
 * A failed status alone is not sufficient evidence of absence. */
export function getRecordedRetryBlock(input:{providerPostId?:string|null;publishedAt?:string|null;lastError?:string|null}):string|null {
 if(input.providerPostId?.trim()||input.publishedAt)
   return "This destination already has publication evidence. Verify the provider record before another attempt.";
 const error=input.lastError??"";
 if(/publication (?:could not be|was not) confirmed|unconfirmed publication|uncertain (?:publication|outcome)|unknown outcome|outcome (?:is )?uncertain|timed?\s*out|timeout|connection reset|socket hang up|fetch failed|failed to fetch|network request failed|UND_ERR_SOCKET|ECONNRESET|ETIMEDOUT/i.test(error))
   return "The previous publication outcome is uncertain. Verify the exact post on the social platform before retrying.";
 return null;
}
