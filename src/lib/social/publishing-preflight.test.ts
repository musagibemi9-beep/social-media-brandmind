import { describe, expect, it } from "vitest";
import { validatePublishingPreflight } from "./publishing-preflight";

const check = (platform: string, caption = "A short caption", mediaUrls: string[] = []) =>
  validatePublishingPreflight({ platform, caption, mediaUrls });
const jpg = "https://cdn.example.com/brand/asset.jpg";
const mp4 = "https://cdn.example.com/brand/asset.mp4";

describe("platform publishing preflight", () => {
  it("allows supported LinkedIn text posts", () => {
    expect(check("linkedin")).toEqual({ valid: true });
  });
  it("rejects unimplemented publishing destinations", () => {
    expect(check("pinterest")).toMatchObject({ valid: false, code: "PUBLISHING_NOT_IMPLEMENTED" });
    expect(check("threads")).toMatchObject({ valid: false, code: "PUBLISHING_NOT_IMPLEMENTED" });
  });
  it("rejects overlength Bluesky text before scheduling", () => {
    expect(check("bluesky", "a".repeat(301))).toMatchObject({ valid: false, code: "BLUESKY_TEXT_TOO_LONG" });
    expect(check("bluesky", "a".repeat(300))).toMatchObject({ valid: true });
  });
  it("rejects exceeding Bluesky's image limit", () => {
    expect(check("bluesky", "Hi", Array(5).fill(jpg))).toMatchObject({ valid: false, code: "BLUESKY_MEDIA_LIMIT" });
  });
  it("rejects an image-less Instagram post and a truncated carousel", () => {
    expect(check("instagram")).toMatchObject({ valid: false, code: "INSTAGRAM_MEDIA_REQUIRED" });
    expect(check("instagram", "Hi", Array(11).fill(jpg))).toMatchObject({ valid: false, code: "INSTAGRAM_MEDIA_LIMIT" });
    expect(check("instagram", "Hi", [jpg])).toMatchObject({ valid: true });
  });
  it("requires one video for TikTok", () => {
    expect(check("tiktok")).toMatchObject({ valid: false, code: "TIKTOK_VIDEO_REQUIRED" });
    expect(check("tiktok", "Hi", [jpg])).toMatchObject({ valid: false, code: "TIKTOK_VIDEO_REQUIRED" });
    expect(check("tiktok", "Hi", [mp4])).toMatchObject({ valid: true });
    expect(check("tiktok", "Hi", [mp4, mp4])).toMatchObject({ valid: false });
  });
  it("does not silently truncate image batches on X or LinkedIn", () => {
    expect(check("x", "Hi", Array(5).fill(jpg))).toMatchObject({ valid: false, code: "X_MEDIA_LIMIT" });
    expect(check("linkedin", "Hi", Array(21).fill(jpg))).toMatchObject({ valid: false, code: "LINKEDIN_MEDIA_LIMIT" });
  });
  it("blocks known video files on image-only adapters", () => {
    for (const provider of ["facebook", "instagram", "x", "bluesky", "linkedin"]) {
      expect(check(provider, "Hi", [mp4])).toMatchObject({ valid: false, code: "VIDEO_NOT_IMPLEMENTED" });
    }
  });
  it("rejects unusable media URLs", () => {
    expect(check("facebook", "Hi", ["blob:abc"])).toMatchObject({ valid: false, code: "MEDIA_URL_INVALID" });
    expect(check("facebook", "Hi", ["javascript:alert(1)"])).toMatchObject({ valid: false, code: "MEDIA_URL_INVALID" });
  });
  it("rejects X formats that the current upload adapter cannot accept", () => {
    expect(check("x", "Hi", ["https://cdn.example.com/image.webp"]))
      .toMatchObject({ valid: false, code: "X_MEDIA_FORMAT" });
  });
});
