import { describe, it, expect } from "vitest";
import { parseSupportCsat, parseSupportReply, parseSupportRequest } from "./validation";

const valid = { category: "publishing", message: "My approved LinkedIn draft cannot be published." };

describe("support validation", () => {
  it("accepts a valid support request", () => {
    const result = parseSupportRequest(valid);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.replyEmail).toBe(null);
      expect(result.value.priority).toBe("normal");
    }
  });

  it("rejects missing categories and short messages", () => {
    expect(parseSupportRequest({ ...valid, category: "admin" }).ok).toBe(false);
    expect(parseSupportRequest({ ...valid, message: "bad" }).ok).toBe(false);
  });

  it("rejects oversized content and malformed contact email", () => {
    expect(parseSupportRequest({ ...valid, message: "x".repeat(2401) }).ok).toBe(false);
    expect(parseSupportRequest({ ...valid, replyEmail: "bad" }).ok).toBe(false);
  });

  it("validates priority fallback, ticket reply bodies, and CSAT bounds", () => {
    const urgent = parseSupportRequest({ ...valid, priority: "urgent", subject: "Outage" });
    expect(urgent.ok).toBe(true);
    if (urgent.ok) {
      expect(urgent.value.priority).toBe("urgent");
      expect(urgent.value.subject).toBe("Outage");
    }

    const fallback = parseSupportRequest({ ...valid, priority: "critical" });
    expect(fallback.ok).toBe(true);
    if (fallback.ok) expect(fallback.value.priority).toBe("normal");

    expect(parseSupportReply({ body: "Follow-up screenshot attached" }).ok).toBe(true);
    expect(parseSupportReply({ body: "x" }).ok).toBe(false);

    expect(parseSupportCsat({ rating: 5, comment: "Resolved quickly!" }).ok).toBe(true);
    expect(parseSupportCsat({ rating: 6 }).ok).toBe(false);
    expect(parseSupportCsat({ rating: 0 }).ok).toBe(false);
  });
});
