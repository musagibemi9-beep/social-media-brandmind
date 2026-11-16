export type SupportCategory = "account" | "publishing" | "scheduling" | "privacy" | "billing" | "other";
export function parseSupportRequest(raw: unknown):
  { ok: true; value: { category: SupportCategory; message: string; replyEmail: string | null } }
  | { ok: false; error: string } {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, error: "Provide a support request." };
  }
  const input = raw as Record<string, unknown>;
  const categories: SupportCategory[] = ["account","publishing","scheduling","privacy","billing","other"];
  if (!categories.includes(input.category as SupportCategory)) return { ok: false, error: "Choose a support topic." };
  if (typeof input.message !== "string") return { ok: false, error: "Describe your issue." };
  const message = input.message.trim();
  if (message.length < 20 || message.length > 2400) {
    return { ok: false, error: "Your message must be between 20 and 2400 characters." };
  }
  const email = input.replyEmail == null || input.replyEmail === "" ? null : input.replyEmail;
  if (email !== null && (typeof email !== "string" || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
    return { ok: false, error: "Provide a valid reply email." };
  }
  return { ok: true, value: { category: input.category as SupportCategory, message, replyEmail: email } };
}
