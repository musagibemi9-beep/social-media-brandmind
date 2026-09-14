import { describe, expect, it } from "vitest";
import { slugifyBrandName } from "@/lib/brand/brand-domain";

describe("slugifyBrandName", () => {
  it("creates a stable URL-safe slug", () => {
    expect(slugifyBrandName("  Maple Microdevelopment! ")).toBe("maple-microdevelopment");
  });

  it("collapses repeated separators", () => {
    expect(slugifyBrandName("Brand   Mind")).toBe("brand-mind");
  });
});
