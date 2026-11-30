import { describe, expect, it } from "vitest";
import { buildMcpRunAuditRow, evaluateAssistantApprovalBoundary } from "./assistant-governance-policy";

describe("Assistant & MCP governance boundary", () => {
  it("classifies publish/schedule/retry as external_publish requiring explicit approval", () => {
    const pub = evaluateAssistantApprovalBoundary("brandmind_publish_now", "brandmind:write");
    expect(pub.riskLevel).toBe("external_publish");
    expect(pub.requiresExplicitUserApproval).toBe(true);

    const read = evaluateAssistantApprovalBoundary("brandmind_get_brand_context", "brandmind:read");
    expect(read.riskLevel).toBe("read");
    expect(read.requiresExplicitUserApproval).toBe(false);
  });

  it("builds bounded audit rows with valid brandId filtering", () => {
    const row = buildMcpRunAuditRow({
      workspaceId: "00000000-0000-0000-0000-000000000001",
      brandId: "not-a-uuid",
      userId: "00000000-0000-0000-0000-000000000002",
      assistantName: "mcp-client",
      actionName: "brandmind_create_draft",
      scopesUsed: ["brandmind:read", "brandmind:write"],
      approvalStatus: "user_confirmed",
      status: "completed",
      durationMs: 42.7,
    });

    expect(row.brand_id).toBeNull();
    expect(row.duration_ms).toBe(43);
    expect(row.approval_status).toBe("user_confirmed");
  });
});
