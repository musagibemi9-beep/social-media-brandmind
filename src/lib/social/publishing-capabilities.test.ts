import { describe, expect, it } from "vitest";
import { PUBLISHING_ADAPTER_CAPABILITIES, getPublishingAdapterCapability,
  detectMediaExtension, unsupportedKnownImageExtensions } from "./publishing-capabilities";

describe("five social publishing adapter capabilities", () => {
  it("covers all five production connectors without claiming live certification", () => {
    expect(["facebook","instagram","linkedin","x","bluesky"].every(platform =>
      Boolean(getPublishingAdapterCapability(platform))
    )).toBe(true);
    expect(PUBLISHING_ADAPTER_CAPABILITIES.map(x=>x.platform)).toContain("tiktok");
    expect(getPublishingAdapterCapability("threads")?.maxImages).toBe(10);
    expect(unsupportedKnownImageExtensions("threads", ["https://cdn.example.com/photo.webp"])).toEqual(["webp"]);
  });
  it("recognizes signed CDN URLs by path, without confusing query strings", () => {
    expect(detectMediaExtension("https://assets.example/a/photo.PNG?token=.mp4")).toBe("png");
    expect(detectMediaExtension("https://assets.example/no-file-extension?token=jpg")).toBe(null);
  });
  it("recognizes Instagram JPEG-only publishing without mislabeling PNG support", () => {
    expect(unsupportedKnownImageExtensions("instagram",[
      "https://assets.example/a.png","https://assets.example/b.webp","https://assets.example/c.jpg",
    ])).toEqual(["png","webp"]);
  });
  it("matches LinkedIn image format support and max 20 adapter images", () => {
    const cap=getPublishingAdapterCapability("linkedin");
    expect(cap?.maxImages).toBe(20);
    expect(unsupportedKnownImageExtensions("linkedin",["https://assets.example/a.webp"])).toEqual(["webp"]);
    expect(unsupportedKnownImageExtensions("linkedin",["https://assets.example/a.png"])).toEqual([]);
  });
  it("matches Bluesky image format support", () => {
    expect(unsupportedKnownImageExtensions("bluesky",["https://a.example/b.gif"])).toEqual(["gif"]);
    expect(unsupportedKnownImageExtensions("bluesky",["https://a.example/b.webp"])).toEqual([]);
  });
});
