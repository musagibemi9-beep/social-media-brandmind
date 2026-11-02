import { describe, expect, it } from "vitest";
import { sanitizeOperationalDetails } from "./monitoring-sanitize";

describe("sanitizeOperationalDetails", () => {
  it("redacts sensitive keys recursively", () => {
    const result = sanitizeOperationalDetails({
      platform: "x",
      accessToken: "secret-access",
      nested: {
        authorization: "Bearer secret",
        refresh_token: "refresh-secret",
        message: "safe",
      },
    });

    expect(result).toEqual({
      platform: "x",
      accessToken: "[redacted]",
      nested: {
        authorization: "[redacted]",
        refresh_token: "[redacted]",
        message: "safe",
      },
    });
  });

  it("truncates oversized strings and arrays", () => {
    const result = sanitizeOperationalDetails({
      message: "x".repeat(900),
      values: Array.from({ length: 40 }, (_, index) => index),
    });

    expect(String(result.message).length).toBeLessThanOrEqual(701);
    expect(Array.isArray(result.values)).toBe(true);
    expect((result.values as unknown[]).length).toBe(30);
  });
});
