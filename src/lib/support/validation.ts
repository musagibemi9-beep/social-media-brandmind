export type SupportCategory = "account" | "publishing" | "scheduling" | "privacy" | "billing" | "other";
export type SupportPriority = "low" | "normal" | "high" | "urgent";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const CATEGORIES: readonly SupportCategory[] = ["account", "publishing", "scheduling", "privacy", "billing", "other"];
const PRIORITIES: readonly SupportPriority[] = ["low", "normal", "high", "urgent"];

export function parseSupportRequest(raw: unknown):
  | {
      ok: true;
      value: {
        category: SupportCategory;
        subject: string;
        priority: SupportPriority;
        message: string;
        replyEmail: string | null;
        workspaceId: string | null;
        brandId: string | null;
      };
    }
  | { ok: false; error: string } {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, error: "Provide a support request." };
  }
  const input = raw as Record<string, unknown>;
  if (!CATEGORIES.includes(input.category as SupportCategory)) {
    return { ok: false, error: "Choose a support topic." };
  }
  if (typeof input.message !== "string") {
    return { ok: false, error: "Describe your issue." };
  }
  const message = input.message.trim();
  if (message.length < 20 || message.length > 2400) {
    return { ok: false, error: "Your message must be between 20 and 2400 characters." };
  }
  const email = input.replyEmail == null || input.replyEmail === "" ? null : input.replyEmail;
  if (email !== null && (typeof email !== "string" || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
    return { ok: false, error: "Provide a valid reply email." };
  }

  const rawSubject = typeof input.subject === "string" ? input.subject.trim() : "";
  if (rawSubject.length > 160) {
    return { ok: false, error: "Subject must be 160 characters or fewer." };
  }
  const subject = rawSubject || message.slice(0, 72) + (message.length > 72 ? "..." : "");

  const priority = PRIORITIES.includes(input.priority as SupportPriority)
    ? (input.priority as SupportPriority)
    : "normal";

  const workspaceId = typeof input.workspaceId === "string" && UUID_RE.test(input.workspaceId.trim())
    ? input.workspaceId.trim()
    : null;
  const brandId = typeof input.brandId === "string" && UUID_RE.test(input.brandId.trim())
    ? input.brandId.trim()
    : null;

  return {
    ok: true,
    value: {
      category: input.category as SupportCategory,
      subject,
      priority,
      message,
      replyEmail: email,
      workspaceId,
      brandId,
    },
  };
}

export function parseSupportReply(raw: unknown):
  | { ok: true; body: string }
  | { ok: false; error: string } {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, error: "Reply payload is required." };
  }
  const body = typeof (raw as Record<string, unknown>).body === "string"
    ? (raw as Record<string, unknown>).body as string
    : "";
  const trimmed = body.trim();
  if (trimmed.length < 2 || trimmed.length > 4000) {
    return { ok: false, error: "Reply must be between 2 and 4000 characters." };
  }
  return { ok: true, body: trimmed };
}

export function parseSupportCsat(raw: unknown):
  | { ok: true; rating: number; comment: string | null }
  | { ok: false; error: string } {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, error: "CSAT feedback is required." };
  }
  const input = raw as Record<string, unknown>;
  const rating = typeof input.rating === "number" ? Math.round(input.rating) : Number.NaN;
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    return { ok: false, error: "Select a satisfaction rating from 1 to 5." };
  }
  const comment = typeof input.comment === "string" && input.comment.trim()
    ? input.comment.trim().slice(0, 1000)
    : null;
  return { ok: true, rating, comment };
}
