import { describe, it, expect } from "vitest";
import { parseSupportRequest } from "./validation";
const valid = { category: "publishing", message: "My approved LinkedIn draft cannot be published." };
describe("support validation", () => {
  it("accepts a valid support request", () => {
    const result = parseSupportRequest(valid);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value.replyEmail).toBe(null);
  });
  it("rejects missing categories and short messages", () => {
    expect(parseSupportRequest({ ...valid, category: "admin" }).ok).toBe(false);
    expect(parseSupportRequest({ ...valid, message: "bad" }).ok).toBe(false);
  });
  it("rejects oversized content and malformed contact email", () => {
    expect(parseSupportRequest({ ...valid, message: "x".repeat(2401) }).ok).toBe(false);
    expect(parseSupportRequest({ ...valid, replyEmail: "bad" }).ok).toBe(false);
  });
});
