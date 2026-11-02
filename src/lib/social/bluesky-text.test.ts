import { describe, expect, it } from "vitest";
import { countBlueskyGraphemes, inspectBlueskyText } from "./bluesky-text";

describe("Bluesky post limits", () => {
  it("accepts exactly 300 visible characters", () => {
    expect(inspectBlueskyText("a".repeat(300))).toMatchObject({ valid: true, graphemes: 300 });
  });
  it("rejects an overlong caption before publishing", () => {
    expect(inspectBlueskyText("a".repeat(301))).toMatchObject({ valid: false, graphemes: 301 });
  });
  it("counts combined emoji and accented characters as single graphemes", () => {
    expect(countBlueskyGraphemes("👩🏽‍💻é")).toBe(2);
    expect(countBlueskyGraphemes("e\u0301")).toBe(1);
  });
  it("checks the byte ceiling independently of graphemes", () => {
    const text = "👨‍👩‍👧‍👦".repeat(125);
    const result = inspectBlueskyText(text);
    expect(result.graphemes).toBe(125);
    expect(result.bytes).toBeGreaterThan(3000);
    expect(result.valid).toBe(false);
  });
  it("includes any appended link in the post length", () => {
    const caption = "A".repeat(285);
    const appended = caption + "\n\nhttps://example.com";
    expect(inspectBlueskyText(caption).valid).toBe(true);
    expect(inspectBlueskyText(appended).valid).toBe(false);
  });
});
