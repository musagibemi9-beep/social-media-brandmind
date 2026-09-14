import { describe, expect, it } from "vitest";
import { validateBrandIdentity } from "./brand-identity-validation";

describe("validateBrandIdentity", () => {
  it("normalizes fields and accepts six-digit HEX colors", () => {
    const result = validateBrandIdentity({
      primaryColor: " #005499 ",
      headingFont: " Montserrat ",
      bodyFont: "Montserrat",
    });

    expect(result.primaryColor).toBe("#005499");
    expect(result.headingFont).toBe("Montserrat");
  });

  it("rejects invalid HEX colors", () => {
    expect(() =>
      validateBrandIdentity({ primaryColor: "blue" }),
    ).toThrow(/6-digit HEX/i);
  });

  it("converts blank optional values to null", () => {
    const result = validateBrandIdentity({
      logoUrl: " ",
      bodyFont: "",
      visualStyle: " ",
    });

    expect(result.logoUrl).toBeNull();
    expect(result.bodyFont).toBeNull();
    expect(result.visualStyle).toBeNull();
  });
});
