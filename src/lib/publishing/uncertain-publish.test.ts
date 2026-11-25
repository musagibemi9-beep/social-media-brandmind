import { describe, expect, it } from "vitest";
import { getRecordedRetryBlock, isUncertainPublishFailure } from "./uncertain-publish";
describe("publishing uncertainty guard", () => {
  it("treats transport and unexpected failures as uncertain", () => {
    expect(isUncertainPublishFailure(new TypeError("fetch failed"))).toBe(true);
    expect(isUncertainPublishFailure(new Error("socket timeout"))).toBe(true);
    expect(isUncertainPublishFailure(null)).toBe(true);
  });
  it("never offers a blind retry after ambiguous provider statuses", () => {
    for (const status of [408,409,425,429,500,502,503,504]) {
      expect(isUncertainPublishFailure({ status })).toBe(true);
    }
  });
  it("keeps definitive authorization and validation failures retryable only after correction", () => {
    for (const status of [400,401,403,404,422]) {
      expect(isUncertainPublishFailure({ status })).toBe(false);
    }
    expect(isUncertainPublishFailure({ status:409, providerResponse:{code:"BRAND_MISMATCH"} })).toBe(false);
    expect(isUncertainPublishFailure({ status:409, providerResponse:{code:"ACCOUNT_INACTIVE"} })).toBe(false);
  });
});

it("requires verification for recorded network failures", () => {
  for (const lastError of ["TypeError: fetch failed", "Failed to fetch", "Network request failed", "UND_ERR_SOCKET"]) {
    expect(getRecordedRetryBlock({ lastError })).toBeTruthy();
  }
  expect(getRecordedRetryBlock({ lastError: "Image rejected (400)" })).toBeNull();
});
