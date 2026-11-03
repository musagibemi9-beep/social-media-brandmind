import { describe, expect, it } from "vitest";
import { inferAnalyticsPermissionState, normalizeSocialScopes } from "./social-scopes";

describe("normalizeSocialScopes", () => {
  it("normalizes comma and whitespace separated scopes", () => {
    expect(normalizeSocialScopes(["openid profile", "email,w_member_social"]))
      .toEqual(["openid", "profile", "email", "w_member_social"]);
  });
});

describe("inferAnalyticsPermissionState", () => {
  it("reports LinkedIn analytics as unsupported when the deployment feature is disabled", () => {
    const result = inferAnalyticsPermissionState(
      "linkedin",
      ["openid", "profile", "email", "w_member_social"],
      { linkedinPostAnalyticsEnabled: false },
    );
    expect(result.status).toBe("unsupported");
    expect(result.message).toContain("Community Management API");
  });

  it("reports missing LinkedIn permission when the feature is enabled", () => {
    const result = inferAnalyticsPermissionState(
      "linkedin",
      ["openid", "profile", "email", "w_member_social"],
      { linkedinPostAnalyticsEnabled: true },
    );
    expect(result.status).toBe("permission_required");
  });

  it("does not require LinkedIn analytics permission when present", () => {
    const result = inferAnalyticsPermissionState(
      "linkedin",
      ["w_member_social", "r_member_postAnalytics"],
      { linkedinPostAnalyticsEnabled: true },
    );
    expect(result.status).toBe("unchecked");
  });
});
