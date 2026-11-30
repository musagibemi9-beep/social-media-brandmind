export const ASSISTANT_EXTERNAL_PUBLISH_TOOLS = new Set([
  "brandmind_publish_now",
  "brandmind_schedule_content",
  "brandmind_retry_publishing",
]);

export type AssistantRiskLevel = "read" | "write" | "external_publish";

export interface AssistantApprovalBoundary {
  toolName: string;
  requiredScope: string;
  riskLevel: AssistantRiskLevel;
  requiresExplicitUserApproval: boolean;
  reason: string;
}

export function evaluateAssistantApprovalBoundary(
  toolName: string,
  requiredScope: string,
): AssistantApprovalBoundary {
  if (ASSISTANT_EXTERNAL_PUBLISH_TOOLS.has(toolName) || requiredScope === "brandmind:publish" || requiredScope === "brandmind:schedule") {
    return {
      toolName,
      requiredScope,
      riskLevel: "external_publish",
      requiresExplicitUserApproval: true,
      reason: "Publishes, schedules, or retries external social provider requests; requires explicit user confirmation and idempotency.",
    };
  }
  if (requiredScope !== "brandmind:read") {
    return {
      toolName,
      requiredScope,
      riskLevel: "write",
      requiresExplicitUserApproval: true,
      reason: "Modifies workspace drafts, plans, brand profile, or knowledge.",
    };
  }
  return {
    toolName,
    requiredScope,
    riskLevel: "read",
    requiresExplicitUserApproval: false,
    reason: "Read-only inspection within authorized workspace scopes.",
  };
}

export interface AssistantRunRecordInput {
  workspaceId: string;
  brandId?: string | null;
  userId: string;
  assistantName: string;
  actionName: string;
  scopesUsed: string[];
  approvalStatus: "not_required" | "user_confirmed" | "policy_blocked";
  status: "completed" | "failed";
  errorMessage?: string | null;
  durationMs?: number | null;
  requestSummary?: Record<string, unknown>;
}

export function buildMcpRunAuditRow(input: AssistantRunRecordInput) {
  const now = new Date().toISOString();
  return {
    workspace_id: input.workspaceId,
    brand_id: input.brandId && /^[0-9a-f-]{36}$/i.test(input.brandId) ? input.brandId : null,
    user_id: input.userId,
    assistant_name: input.assistantName.slice(0, 80),
    action_name: input.actionName.slice(0, 120),
    scopes_used: input.scopesUsed.slice(0, 12),
    approval_status: input.approvalStatus,
    status: input.status,
    error_message: input.errorMessage ? input.errorMessage.slice(0, 500) : null,
    duration_ms: typeof input.durationMs === "number" && Number.isFinite(input.durationMs)
      ? Math.max(0, Math.round(input.durationMs))
      : null,
    request_summary: input.requestSummary ?? {},
    started_at: now,
    completed_at: now,
  };
}
