import { describe, expect, it } from "vitest";
import { internalPublishingUrl, isAuthorizedToPublish, readOAuthBearer } from "./publishing-delegation";

describe("OAuth publishing delegation boundaries", () => {
  it("allows publish scope or legacy write scope, but not read/drafts/schedule", () => {
    expect(isAuthorizedToPublish(new Set(["brandmind:publish"]))).toBe(true);
    expect(isAuthorizedToPublish(new Set(["brandmind:write"]))).toBe(true);
    for (const scope of ["brandmind:read","brandmind:drafts","brandmind:schedule","brandmind:plan"]) {
      expect(isAuthorizedToPublish(new Set([scope]))).toBe(false);
    }
  });
  it("only accepts the signed OAuth token wire format", () => {
    expect(readOAuthBearer("Bearer abc_DEF.zyx-987")).toBe("abc_DEF.zyx-987");
    expect(readOAuthBearer("Bearer somethingelse")).toBe(null);
    expect(readOAuthBearer("Basic abc.DEF")).toBe(null);
    expect(readOAuthBearer("Bearer abc.def\nX-Other: something")).toBe(null);
    expect(readOAuthBearer(null)).toBe(null);
  });
  it("never forwards a token to a different server, an insecure remote URL or userinfo URL", () => {
    expect(internalPublishingUrl("https://social-media-brandmind.vercel.app","https://social-media-brandmind.vercel.app/")?.pathname).toBe("/api/publishing/publish-now");
    expect(internalPublishingUrl("https://social-media-brandmind.vercel.app","https://evil.example/")).toBe(null);
    expect(internalPublishingUrl("https://social-media-brandmind.vercel.app","http://social-media-brandmind.vercel.app")).toBe(null);
    expect(internalPublishingUrl("https://social-media-brandmind.vercel.app","https://person:pass@social-media-brandmind.vercel.app")).toBe(null);
    expect(internalPublishingUrl("https://social-media-brandmind.vercel.app","not-a-url")).toBe(null);
  });
  it("supports local dev without allowing remote HTTP", () => {
    expect(internalPublishingUrl("http://localhost:3000","http://localhost:3000")?.pathname).toBe("/api/publishing/publish-now");
    expect(internalPublishingUrl("http://localhost:3000","http://localhost:3001")).toBe(null);
  });
});
