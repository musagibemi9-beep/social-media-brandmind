import { describe, expect, it } from "vitest";
import { isApprovedIntegrationOrigin, resolveIntegrationOrigin } from "./approved-origin";

describe("approved integration origins", () => {
  it("accepts both production domains and configured https app urls", () => {
    expect(isApprovedIntegrationOrigin("https://arstarcom.vercel.app")).toBe(true);
    expect(isApprovedIntegrationOrigin("https://social-media-brandmind.vercel.app")).toBe(true);
    expect(isApprovedIntegrationOrigin("https://app.arstarcom.example", {
      NEXT_PUBLIC_APP_URL: "https://app.arstarcom.example/",
    })).toBe(true);
  });

  it("rejects lookalike hosts, userinfo, non-https production origins, and trailing paths", () => {
    expect(isApprovedIntegrationOrigin("https://arstarcom.vercel.app.evil.test")).toBe(false);
    expect(isApprovedIntegrationOrigin("https://user@arstarcom.vercel.app")).toBe(false);
    expect(isApprovedIntegrationOrigin("http://arstarcom.vercel.app")).toBe(false);
    expect(isApprovedIntegrationOrigin("https://arstarcom.vercel.app/")).toBe(false);
    expect(isApprovedIntegrationOrigin(null)).toBe(false);
  });

  it("resolves approved request origins and falls back to canonical origin otherwise", () => {
    expect(resolveIntegrationOrigin({ url: "https://social-media-brandmind.vercel.app/api/integrations/canva" }))
      .toBe("https://social-media-brandmind.vercel.app");
    expect(resolveIntegrationOrigin({ url: "https://evil.example/api/integrations/canva" }))
      .toBe("https://arstarcom.vercel.app");
  });
});
