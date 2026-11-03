import { describe, expect, it } from "vitest";
import { resolveAccountScope, resolveGlobalAccountsDestination, visibleSocialAccounts } from "./brand-account-scope";
const workspaces = [
  { id: "maple-workspace", name: "Maple", brandIds: ["maple"] },
  { id: "photex-workspace", name: "Photex", brandIds: ["photex"] },
];
const accounts = [
  { brand_id: "maple", account_name: "Maple account" },
  { brand_id: "photex", account_name: "Photex Facebook" },
  { brand_id: "photex", account_name: "Photex Instagram" },
];
describe("brand account isolation", () => {
  it("takes the brand URL over a stale workspace cookie", () => {
    const scope = resolveAccountScope("/dashboard/brands/photex/social-accounts", workspaces, "maple-workspace");
    expect(scope.workspace?.id).toBe("photex-workspace");
    expect(scope.accountsHref).toBe("/dashboard/brands/photex/social-accounts");
    expect(visibleSocialAccounts(accounts, scope).map((a) => a.account_name)).toEqual(["Photex Facebook", "Photex Instagram"]);
  });
  it("shows only selected workspace accounts outside brand pages", () => {
    const scope = resolveAccountScope("/dashboard", workspaces, "maple-workspace");
    expect(visibleSocialAccounts(accounts, scope).map((a) => a.account_name)).toEqual(["Maple account"]);
  });
  it("does not show unrelated accounts when the brand URL is unknown", () => {
    const scope = resolveAccountScope("/dashboard/brands/unknown", workspaces, "maple-workspace");
    expect(visibleSocialAccounts(accounts, scope)).toEqual([]);
  });
});


describe("global Accounts brand selection", () => {
  it("does not silently choose the first brand when multiple brands are available", () => {
    expect(resolveGlobalAccountsDestination(["maple", "photex"], null)).toBeNull();
  });

  it("routes a single-brand workspace directly to its scoped account manager", () => {
    expect(resolveGlobalAccountsDestination(["photex"], null)).toBe(
      "/dashboard/brands/photex/social-accounts",
    );
  });

  it("routes an explicit valid brand selection to the scoped account manager", () => {
    expect(resolveGlobalAccountsDestination(["maple", "photex"], "photex")).toBe(
      "/dashboard/brands/photex/social-accounts",
    );
  });

  it("rejects a requested brand that is not available in the active workspace", () => {
    expect(resolveGlobalAccountsDestination(["maple", "photex"], "unknown")).toBeNull();
  });
});
