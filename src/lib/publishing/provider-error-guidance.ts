// Explain recorded provider errors without triggering publishing retries.
// These hints supplement, not replace, manual provider receipt verification.
export type ProviderFailureCategory =
  | "billing" | "media" | "authorization" | "rate_limit" | "unconfirmed" | "unknown";
export type ProviderFailureAdvice = {
  category: ProviderFailureCategory;
  headline: string;
  action: string;
  safeToRetry: false;
};
export function getProviderFailureAdvice(platform: string, error: string | null | undefined): ProviderFailureAdvice {
  const name=(platform||"provider").toLowerCase();
  const detail=String(error||"").toLowerCase();
  if (name==="x" && /(?:\b402\b|payment required|insufficient credits|credits depleted|billing)/i.test(detail)) {
    return {category:"billing",headline:"X developer billing or access restriction",
      action:"Review your X API plan or developer billing before attempting another post. This is not a formatting issue.",
      safeToRetry:false};
  }
  if (/(?:\b324\b|\b9004\b|missing or invalid image|only photo or video can be accepted|image container failed|media could not be fetched|invalid media|unsupported image)/i.test(detail)) {
    return {category:"media",headline:"Provider rejected the media",
      action:"Inspect the saved post's actual file format, dimensions, public accessibility and platform limits. Replace or re-export unsuitable media; do not retry an unchanged file.",
      safeToRetry:false};
  }
  if (/(?:\b401\b|\b403\b|unauthori[sz]ed|permission denied|insufficient scope|expired token|reconnect|revoked token)/i.test(detail)) {
    return {category:"authorization",headline:"Account authorization needs attention",
      action:"Check the account identity and required permissions. Reconnect only if the existing authorization is invalid.",
      safeToRetry:false};
  }
  if (/(?:\b429\b|rate.limit|too many requests|quota exceeded)/i.test(detail)) {
    return {category:"rate_limit",headline:"Provider rate or quota limit",
      action:"Read the provider's retry-after/quota details and wait or adjust the posting schedule. Avoid repeated manual retries.",
      safeToRetry:false};
  }
  if (/(?:not confirmed|uncertain|timeout|timed out|unknown outcome|connection reset|network)/i.test(detail)) {
    return {category:"unconfirmed",headline:"Publication outcome is uncertain",
      action:"Check the connected platform for the exact post and verify its native receipt before recording a result. Never retry blindly.",
      safeToRetry:false};
  }
  return {category:"unknown",headline:"Publishing failure needs review",
    action:"Inspect the recorded error, verify provider account health and run media readiness before considering a new attempt. No automatic retry is recommended.",
    safeToRetry:false};
}

/**
 * Identify explicit account token/permission revocation returned during publishing
 * so social_accounts does not stay falsely labeled "connected".
 * Never classify content/media validation errors or billing limits (e.g. X 402) as expired OAuth.
 */
export function isProviderAuthorizationRevokedError(
  platform: string,
  status: number | null | undefined,
  providerData: unknown,
  message = "",
): boolean {
  if (status === 401) return true;
  const record = providerData && typeof providerData === "object" ? (providerData as Record<string, unknown>) : null;
  const nestedError = record?.error && typeof record.error === "object" ? (record.error as Record<string, unknown>) : null;
  const code = typeof nestedError?.code === "number" ? nestedError.code : typeof record?.code === "number" ? record.code : null;
  const rawMessage = [
    typeof nestedError?.message === "string" ? nestedError.message : "",
    typeof record?.message === "string" ? record.message : "",
    message,
  ].join(" ");
  if (code === 190) return true;
  if (["facebook", "instagram", "threads"].includes(platform.toLowerCase())) {
    if (/pages_read_engagement|pages_manage_posts|instagram_content_publish|error validating access token|session has expired|user access token.*not active|permissions error/i.test(rawMessage)) {
      return true;
    }
  }
  if (/revoked token|token has expired|invalid oauth.*token|unauthorized/i.test(rawMessage) && status !== 402) {
    return true;
  }
  return false;
}
