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
    expect(check("reddit")).toMatchObject({ valid: false, code: "PUBLISHING_NOT_IMPLEMENTED" });
    expect(check("threads")).toEqual({ valid: true });
  });
  it("keeps Pinterest image publishing disabled until provider certification", () => {
    const previous = process.env.PINTEREST_PUBLISHING_ENABLED;
    delete process.env.PINTEREST_PUBLISHING_ENABLED;
    try {
      expect(check("pinterest")).toMatchObject({ valid: false, code: "PINTEREST_PUBLISHING_NOT_CERTIFIED" });
      expect(check("pinterest","A Pin",[jpg])).toMatchObject({ valid: false, code: "PINTEREST_PUBLISHING_NOT_CERTIFIED" });
    } finally {
      if (previous === undefined) delete process.env.PINTEREST_PUBLISHING_ENABLED;
      else process.env.PINTEREST_PUBLISHING_ENABLED = previous;
    }
  });
  it("checks Pinterest media limits after explicitly enabling the pilot", () => {
    const previous = process.env.PINTEREST_PUBLISHING_ENABLED;
    process.env.PINTEREST_PUBLISHING_ENABLED = "true";
    try {
      expect(check("pinterest","Image",[])).toMatchObject({valid:false,code:"PINTEREST_IMAGE_REQUIRED"});
      expect(check("pinterest","Image",[jpg,jpg])).toMatchObject({valid:false,code:"PINTEREST_IMAGE_REQUIRED"});
      expect(check("pinterest","Image",[mp4])).toMatchObject({valid:false,code:"PINTEREST_IMAGE_REQUIRED"});
      expect(check("pinterest","Image",[jpg])).toEqual({valid:true});
      expect(check("pinterest","x".repeat(501),[jpg])).toMatchObject({valid:false,code:"PINTEREST_DESCRIPTION_TOO_LONG"});
    } finally {
      if (previous === undefined) delete process.env.PINTEREST_PUBLISHING_ENABLED;
      else process.env.PINTEREST_PUBLISHING_ENABLED = previous;
    }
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
  it("permits Threads text, image and carousels, and blocks invalid formats or oversized captions", () => {
    expect(check("threads", "Text only")).toEqual({ valid: true });
    expect(check("threads", "")).toMatchObject({ valid: false, code: "THREADS_TEXT_REQUIRED" });
    expect(check("threads", "a".repeat(501))).toMatchObject({ valid: false, code: "THREADS_TEXT_TOO_LONG" });
    expect(check("threads", "Hello", [jpg])).toEqual({ valid: true });
    expect(check("threads", "Hello", [jpg, jpg])).toEqual({ valid: true });
    expect(check("threads", "Hello", Array(11).fill(jpg))).toMatchObject({ valid: false, code: "THREADS_MEDIA_LIMIT" });
    expect(check("threads", "Hello", ["https://cdn.example.com/photo.webp"])).toMatchObject({ valid: false, code: "THREADS_MEDIA_FORMAT" });
    expect(check("threads", "Hello", [mp4])).toMatchObject({ valid: false, code: "THREADS_VIDEO_NOT_CERTIFIED" });
  });
  it("requires one video for TikTok", () => {
    expect(check("tiktok")).toMatchObject({ valid: false, code: "TIKTOK_SINGLE_MP4_REQUIRED" });
    expect(check("tiktok", "Hi", [jpg])).toMatchObject({ valid: false, code: "TIKTOK_SINGLE_MP4_REQUIRED" });
    expect(check("tiktok", "Hi", [mp4])).toMatchObject({ valid: false, code: "TIKTOK_VIDEO_NOT_CERTIFIED" });
    expect(check("tiktok", "Hi", [mp4, mp4])).toMatchObject({ valid: false });
  });
  it("does not silently truncate image batches on X or LinkedIn", () => {
    expect(check("x", "Hi", Array(5).fill(jpg))).toMatchObject({ valid: false, code: "X_MEDIA_LIMIT" });
    expect(check("linkedin", "Hi", Array(21).fill(jpg))).toMatchObject({ valid: false, code: "LINKEDIN_MEDIA_LIMIT" });
  });
  it("gates new video publishing but preserves images",()=>{
    for(const platform of ["facebook","linkedin","threads","tiktok"]){
      expect(check(platform,"Hi",[mp4])).toMatchObject({valid:false,code:platform.toUpperCase()+"_VIDEO_NOT_CERTIFIED"});
    }
    for(const platform of ["facebook","linkedin","threads"]){
      expect(check(platform,"Hi",[jpg])).toEqual({valid:true});
    }
    for(const platform of ["x","bluesky"]){
      expect(check(platform,"Hi",[mp4])).toMatchObject({valid:false,code:"VIDEO_NOT_IMPLEMENTED"});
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
  it("blocks known non-JPEG media on Instagram before container creation", () => {
    for (const suffix of ["png", "webp", "gif", "heic", "avif"]) {
      expect(check("instagram","Image", ["https://cdn.example.com/asset."+suffix+"?sig=abc"]))
        .toMatchObject({valid:false,code:"INSTAGRAM_MEDIA_FORMAT"});
    }
    expect(check("instagram","Image", ["https://cdn.example.com/asset.jpeg?sig=abc"]))
      .toEqual({valid:true});
  });
  it("rejects unsupported image formats on LinkedIn and Bluesky", () => {
    expect(check("linkedin","Hello",["https://cdn.example.com/photo.webp"]))
      .toMatchObject({valid:false,code:"LINKEDIN_MEDIA_FORMAT"});
    expect(check("bluesky","Hello",["https://cdn.example.com/animation.gif"]))
      .toMatchObject({valid:false,code:"BLUESKY_MEDIA_FORMAT"});
  });
  it("rejects an excessive Facebook batch rather than silently posting it", () => {
    expect(check("facebook","Hello",Array(21).fill(jpg)))
      .toMatchObject({valid:false,code:"FACEBOOK_MEDIA_LIMIT"});
    expect(check("facebook","Hello",Array(20).fill(jpg))).toEqual({valid:true});
  });
});
