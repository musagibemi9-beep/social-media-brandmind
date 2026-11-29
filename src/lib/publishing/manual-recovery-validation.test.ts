import { describe, expect, it } from "vitest";
import { validateManualPublishingResolution as check } from "./manual-recovery-validation";
const base = { platform: "bluesky", resolution: "published", evidenceUrl: "https://bsky.app/profile/example.bsky.social/post/123", explanation: "Verified the exact post on the provider.", acknowledged: true };
describe("uncertain publishing recovery validation", () => {
  it("accepts verified provider post URLs including @handle paths", () => {
    expect(check(base)).toMatchObject({ valid: true });
    expect(check({...base, platform:"facebook", evidenceUrl:"https://fb.watch/abc123/"})).toMatchObject({valid:true});
    expect(check({...base, platform:"linkedin", evidenceUrl:"https://www.linkedin.com/feed/update/urn:li:activity:123"})).toMatchObject({valid:true});
    expect(check({...base, platform:"threads", evidenceUrl:"https://www.threads.net/@brand/post/123"})).toMatchObject({valid:true});
    expect(check({...base, platform:"threads", evidenceUrl:"https://www.threads.com/@brand/post/123"})).toMatchObject({valid:true});
    expect(check({...base, platform:"tiktok", evidenceUrl:"https://www.tiktok.com/@brand/video/123"})).toMatchObject({valid:true});
    expect(check({...base, platform:"tiktok", evidenceUrl:"https://vm.tiktok.com/ZM12345/"})).toMatchObject({valid:true});
    expect(check({...base, platform:"youtube", evidenceUrl:"https://www.youtube.com/@brand/shorts/abc123XYZ"})).toMatchObject({valid:true});
    expect(check({...base, platform:"youtube", evidenceUrl:"https://youtu.be/abc123XYZ"})).toMatchObject({valid:true});
    expect(check({...base, platform:"pinterest", evidenceUrl:"https://www.pinterest.com/pin/123456/"})).toMatchObject({valid:true});
    expect(check({...base, platform:"pinterest", evidenceUrl:"https://pin.it/abc123"})).toMatchObject({valid:true});
  });
  it("blocks unrelated hosts, credential injection, ports, whitespace, and non-post paths", () => {
    for (const evidenceUrl of [
      "https://bsky.app.evil.test/post/123",
      "https://example.com/post/123",
      "http://bsky.app/profile/a/post/12",
      "https://user@bsky.app/post/123",
      "https://user@www.tiktok.com/@brand/video/123",
      "https://bsky.app:8443/profile/a/post/123",
      "https://bsky.app/profile/a/post/123 extra",
      "https://bsky.app/",
      "https://bsky.app/?query=1",
      "https://bsky.app/#frag",
      "https://bsky.app//double",
    ]) {
      expect(check({...base,evidenceUrl})).toMatchObject({valid:false});
    }
    expect(check({...base, platform:"tiktok", evidenceUrl:"https://user@www.tiktok.com/@brand/video/123"})).toMatchObject({valid:false});
  });
  it("requires explicit confirmation and an adequate explanation", () => {
    expect(check({...base,acknowledged:false})).toMatchObject({valid:false});
    expect(check({...base,explanation:"yes"})).toMatchObject({valid:false});
  });
  it("allows verified absence only without publication evidence", () => {
    expect(check({...base,resolution:"failed",evidenceUrl:null})).toMatchObject({valid:true,evidenceUrl:null});
    expect(check({...base,resolution:"failed"})).toMatchObject({valid:false});
  });
});
