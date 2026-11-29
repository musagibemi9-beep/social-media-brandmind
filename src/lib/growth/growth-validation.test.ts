import { describe, expect, it } from "vitest";
import {
  nextLocalDateTimeForUtcSlot,
  normalizeGrowthSlug,
  normalizeHexColor,
  parseLinkPageItems,
  sanitizeSafePublicHref,
  shouldTrackPublicPageView,
  topBestTimeSlots,
} from "./growth-validation";

describe("growth validation & public page safety", () => {
  it("normalizes safe slugs and rejects reserved or too-short slugs", () => {
    expect(normalizeGrowthSlug("  Kampala Coffee Co! ")).toBe("kampala-coffee-co");
    expect(normalizeGrowthSlug("dashboard")).toBeNull();
    expect(normalizeGrowthSlug("a")).toBeNull();
    expect(normalizeGrowthSlug("api")).toBeNull();
  });

  it("blocks dangerous URLs and non-hex CSS values", () => {
    expect(sanitizeSafePublicHref("javascript:alert(1)")).toBeNull();
    expect(sanitizeSafePublicHref("data:text/html,xss")).toBeNull();
    expect(sanitizeSafePublicHref("https://user:pass@example.com")).toBeNull();
    expect(sanitizeSafePublicHref("https://arstarcom.com/shop")).toBe("https://arstarcom.com/shop");
    expect(normalizeHexColor("red; background:url(x)")).toBe("#6500D4");
    expect(normalizeHexColor("#FF8A00")).toBe("#FF8A00");
  });

  it("filters link page entries and ranks best-time slots cleanly", () => {
    const links = parseLinkPageItems([
      { label: "Book consult", url: "https://example.com/book" },
      { label: "Bad link", url: "javascript:void(0)" },
      { label: "", url: "https://example.com" },
    ]);
    expect(links).toEqual([{ label: "Book consult", url: "https://example.com/book" }]);

    const top = topBestTimeSlots([
      { brand_id: "b1", platform: "instagram", dow: 1, hour: 9, published_posts: 4 },
      { brand_id: "b1", platform: "linkedin", dow: 3, hour: 14, published_posts: 9 },
    ]);
    expect(top[0].platform).toBe("linkedin");
    expect(top[0].label).toBe("Wednesday · 14:00 UTC");

    const next = nextLocalDateTimeForUtcSlot(3, 14, new Date("2026-11-29T12:00:00Z"));
    expect(next).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
  });

  it("blocks bots, prefetches, and empty user agents from incrementing public page views", () => {
    expect(shouldTrackPublicPageView({ userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X) AppleWebKit/537.36 Chrome/128.0 Safari/537.36" })).toBe(true);
    expect(shouldTrackPublicPageView({ userAgent: "facebookexternalhit/1.1" })).toBe(false);
    expect(shouldTrackPublicPageView({ userAgent: "Googlebot/2.1 (+http://www.google.com/bot.html)" })).toBe(false);
    expect(shouldTrackPublicPageView({ userAgent: "curl/8.4.0" })).toBe(false);
    expect(shouldTrackPublicPageView({ userAgent: "Mozilla/5.0 ...", nextRouterPrefetch: "1" })).toBe(false);
    expect(shouldTrackPublicPageView({ userAgent: "Mozilla/5.0 ...", purpose: "prefetch" })).toBe(false);
    expect(shouldTrackPublicPageView({ userAgent: "" })).toBe(false);
  });
});
