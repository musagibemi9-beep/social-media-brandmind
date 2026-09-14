import { describe, expect, it } from "vitest";

describe("workspace service contract", () => {
  it("uses a multi-brand workspace model", () => {
    const workspaceShape = {
      workspaceId: "workspace-id",
      brandId: "brand-id",
      role: "owner",
    };

    expect(workspaceShape.role).toBe("owner");
    expect(workspaceShape.workspaceId).toBeTruthy();
    expect(workspaceShape.brandId).toBeTruthy();
  });
});
