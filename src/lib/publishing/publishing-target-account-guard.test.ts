import { describe, expect, it } from "vitest";
import { validatePublishingAccountGuard } from "./publishing-target-account-guard";
const valid = { contentBrandId: "brand-A", accountBrandId: "brand-A", accountStatus: "connected", metadata: {} };
describe("scheduled publishing account guard", () => {
  it("allows a connected account belonging to the content brand", () => {
    expect(validatePublishingAccountGuard(valid)).toEqual({ valid: true });
  });
  it("blocks publishing to another brand even if connected", () => {
    expect(validatePublishingAccountGuard({ ...valid, accountBrandId: "brand-B" })).toMatchObject({ valid: false, code: "BRAND_MISMATCH" });
  });
  it("blocks publishing to disconnected accounts, even if tokens remain usable", () => {
    for (const status of ["disconnected", "expired", "error", "revoked", null]) {
      expect(validatePublishingAccountGuard({ ...valid, accountStatus: status })).toMatchObject({ valid: false, code: "ACCOUNT_INACTIVE" });
    }
  });
  it("blocks archived cross-brand connections regardless of status", () => {
    expect(validatePublishingAccountGuard({ ...valid, metadata: { brandmindArchived: true } })).toMatchObject({ valid: false, code: "ACCOUNT_INACTIVE" });
  });
  it("denies missing brand ownership by default", () => {
    expect(validatePublishingAccountGuard({ ...valid, contentBrandId: null })).toMatchObject({ valid: false, code: "BRAND_MISMATCH" });
  });
  it("blocks publishing when the owning brand is archived", () => {
    expect(validatePublishingAccountGuard({ ...valid, brandStatus: "archived" })).toMatchObject({ valid: false, code: "ACCOUNT_INACTIVE" });
  });
  it("blocks expired access tokens without valid refresh tokens and allows refreshable tokens", () => {
    const nowMs = Date.parse("2026-12-01T12:00:00.000Z");
    expect(
      validatePublishingAccountGuard({
        ...valid,
        tokenExpiresAt: "2026-12-01T11:00:00.000Z",
        hasRefreshToken: false,
        nowMs,
      }),
    ).toMatchObject({ valid: false, code: "ACCOUNT_INACTIVE" });
    expect(
      validatePublishingAccountGuard({
        ...valid,
        tokenExpiresAt: "2026-12-01T11:00:00.000Z",
        hasRefreshToken: true,
        refreshTokenExpiresAt: "2026-12-01T11:30:00.000Z",
        nowMs,
      }),
    ).toMatchObject({ valid: false, code: "ACCOUNT_INACTIVE" });
    expect(
      validatePublishingAccountGuard({
        ...valid,
        tokenExpiresAt: "2026-12-01T11:00:00.000Z",
        hasRefreshToken: true,
        refreshTokenExpiresAt: "2026-12-15T00:00:00.000Z",
        nowMs,
      }),
    ).toEqual({ valid: true });
  });
});
