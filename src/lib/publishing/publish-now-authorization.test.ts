import { describe, expect, it } from "vitest";
import { canUserPublishForBrand } from "./publish-now-authorization";

describe("publish-now workspace role authorization", () => {
  it("allows workspace owner by owner_id or membership role", () => {
    expect(canUserPublishForBrand({ userId: "u1", workspaceOwnerId: "u1" })).toBe(true);
    expect(canUserPublishForBrand({ userId: "u1", workspaceOwnerId: "other", memberRole: "owner" })).toBe(true);
  });

  it("allows workspace admin without requiring workspace owner_id", () => {
    expect(canUserPublishForBrand({ userId: "u2", workspaceOwnerId: "u1", memberRole: "admin" })).toBe(true);
  });

  it("denies ordinary members and non-members", () => {
    expect(canUserPublishForBrand({ userId: "u3", workspaceOwnerId: "u1", memberRole: "member" })).toBe(false);
    expect(canUserPublishForBrand({ userId: "u4", workspaceOwnerId: "u1", memberRole: null })).toBe(false);
    expect(canUserPublishForBrand({ userId: "", workspaceOwnerId: "u1", memberRole: "admin" })).toBe(false);
  });
});
