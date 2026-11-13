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
