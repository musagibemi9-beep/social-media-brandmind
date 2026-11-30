import { createAdminClient } from "@/lib/supabase/admin";
import {
  buildMcpRunAuditRow,
  evaluateAssistantApprovalBoundary,
  ASSISTANT_EXTERNAL_PUBLISH_TOOLS,
  type AssistantApprovalBoundary,
  type AssistantRiskLevel,
  type AssistantRunRecordInput,
} from "./assistant-governance-policy";

export {
  ASSISTANT_EXTERNAL_PUBLISH_TOOLS,
  buildMcpRunAuditRow,
  evaluateAssistantApprovalBoundary,
  type AssistantApprovalBoundary,
  type AssistantRiskLevel,
  type AssistantRunRecordInput,
};

export async function recordAssistantRun(input: AssistantRunRecordInput): Promise<void> {
  try {
    const admin = createAdminClient();
    const row = buildMcpRunAuditRow(input);
    const { error } = await admin.from("arstar_assistant_runs").insert(row);
    if (error && error.code !== "42P01" && error.code !== "PGRST205") {
      console.error("Failed to persist arstar_assistant_runs:", error.message);
    }
  } catch {
    // Audit persistence should not fail an already-completed user tool call
  }
}

export interface AssistantRunSummary {
  id: string;
  assistant_name: string;
  action_name: string;
  scopes_used: string[];
  approval_status: string;
  status: string;
  error_message: string | null;
  duration_ms: number | null;
  completed_at: string | null;
}

export async function listRecentAssistantRuns(
  workspaceId: string,
  limit = 12,
): Promise<AssistantRunSummary[]> {
  try {
    const admin = createAdminClient();
    const { data, error } = await admin
      .from("arstar_assistant_runs")
      .select("id, assistant_name, action_name, scopes_used, approval_status, status, error_message, duration_ms, completed_at")
      .eq("workspace_id", workspaceId)
      .order("created_at", { ascending: false })
      .limit(limit);
    if (error || !Array.isArray(data)) return [];
    return data as AssistantRunSummary[];
  } catch {
    return [];
  }
}
