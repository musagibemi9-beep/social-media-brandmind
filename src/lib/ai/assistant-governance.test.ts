import { describe, expect, it } from "vitest";
import {
  buildMcpRunAuditRow,
  evaluateAssistantApprovalBoundary,
  evaluateWorkspaceRolePermission,
} from "./assistant-governance-policy";

describe("Assistant & MCP governance boundary", () => {
  it("classifies publish/schedule/retry and writes as requiring explicit approval", () => {
    const pub = evaluateAssistantApprovalBoundary("brandmind_publish_now", "brandmind:write");
    expect(pub.riskLevel).toBe("external_publish");
    expect(pub.requiresExplicitUserApproval).toBe(true);

    const writeBrief = evaluateAssistantApprovalBoundary("prepare_campaign_brief", "brandmind:write");
    expect(writeBrief.riskLevel).toBe("write");
    expect(writeBrief.requiresExplicitUserApproval).toBe(true);

    const read = evaluateAssistantApprovalBoundary("brandmind_get_brand_context", "brandmind:read");
    expect(read.riskLevel).toBe("read");
    expect(read.requiresExplicitUserApproval).toBe(false);
  });

  it("blocks member roles from executing or approving external publish actions", () => {
    expect(evaluateWorkspaceRolePermission({ role: "member", riskLevel: "external_publish" })).toMatchObject({
      ok: false,
    });
    expect(evaluateWorkspaceRolePermission({ role: "member", riskLevel: "write" })).toMatchObject({
      ok: true,
    });
    expect(evaluateWorkspaceRolePermission({ role: "admin", riskLevel: "external_publish" })).toMatchObject({
      ok: true,
    });
    expect(evaluateWorkspaceRolePermission({ role: null, riskLevel: "read" })).toMatchObject({
      ok: false,
    });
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

  it("forces publish_post and schedule_post into explicit user approval with publishing scopes", () => {
    const publishBoundary = evaluateAssistantApprovalBoundary("publish_post", "brandmind:publish");
    expect(publishBoundary.riskLevel).toBe("external_publish");
    expect(publishBoundary.requiresExplicitUserApproval).toBe(true);

    const scheduleBoundary = evaluateAssistantApprovalBoundary("schedule_post", "brandmind:schedule");
    expect(scheduleBoundary.riskLevel).toBe("external_publish");
    expect(scheduleBoundary.requiresExplicitUserApproval).toBe(true);
  });
});
