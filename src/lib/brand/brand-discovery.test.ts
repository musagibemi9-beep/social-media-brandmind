import { describe, expect, it } from "vitest";
import { extractPageSignals, extractRelatedNames, extractSocialProfiles, isCrawlableUrl, normalizeCrawlUrl, prioritizeUrl } from "@/lib/brand/brand-discovery";

describe("brand discovery", () => {
  it("normalizes crawl URLs and removes fragments", () => {
    const url = normalizeCrawlUrl("https://example.com/about#team");
    expect(url.toString()).toBe("https://example.com/about");
  });

  it("only crawls public HTML URLs on the same hostname", () => {
    const root = normalizeCrawlUrl("https://example.com");
    expect(isCrawlableUrl(normalizeCrawlUrl("https://example.com/about"), root)).toBe(true);
    expect(isCrawlableUrl(normalizeCrawlUrl("https://other.example.com/about"), root)).toBe(false);
    expect(isCrawlableUrl(normalizeCrawlUrl("https://example.com/file.pdf"), root)).toBe(false);
  });

  it("prioritizes useful brand pages", () => {
    expect(prioritizeUrl(normalizeCrawlUrl("https://example.com/about"))).toBeGreaterThan(prioritizeUrl(normalizeCrawlUrl("https://example.com/random")));
  });

  it("extracts page signals and absolute links", () => {
    const html = `<html><head><title>Maple Microdevelopment</title><meta property="og:site_name" content="Maple Microdevelopment"></head><body><h1>Community Development</h1><p>Local work.</p><a href="/about">About</a><a href="https://instagram.com/maple">Instagram</a></body></html>`;
    const result = extractPageSignals(html, "https://example.com/");
    expect(result.title).toBe("Maple Microdevelopment");
    expect(result.headings).toContain("Community Development");
    expect(result.links).toContain("https://example.com/about");
    expect(result.links).toContain("https://instagram.com/maple");
  });

  it("discovers public social profiles by platform", () => {
    const profiles = extractSocialProfiles([
      "https://www.facebook.com/example",
      "https://www.instagram.com/example",
      "https://www.linkedin.com/company/example",
      "https://x.com/example",
      "https://www.youtube.com/@example",
      "https://www.tiktok.com/@example",
      "https://bsky.app/profile/example.bsky.social",
    ]);
    expect(profiles.map((p) => p.platform)).toEqual(["facebook", "instagram", "linkedin", "x", "youtube", "tiktok", "bluesky"]);
  });

  it("deduplicates related names and ignores generic navigation labels", () => {
    expect(extractRelatedNames("Maple Microdevelopment", ["Maple Microdevelopment", "About", "Community Development"], { "og:site_name": "Maple Microdevelopment" })).toEqual([
      "Maple Microdevelopment", "Community Development"
    ]);
  });
});
