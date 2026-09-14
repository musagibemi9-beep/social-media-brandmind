import { describe, expect, it } from "vitest";
import { validateBrandIdentity } from "./brand-identity-validation";

describe("brand identity service boundary", () => {
  it("has a stable validated payload for future persistence", () => {
    const result = validateBrandIdentity({
      primaryColor: "#005499",
      headingFont: "Montserrat",
      bodyFont: "Montserrat",
    });

    expect(result).toMatchObject({
      primaryColor: "#005499",
      headingFont: "Montserrat",
      bodyFont: "Montserrat",
    });
  });
});
