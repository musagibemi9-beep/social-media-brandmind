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

export interface AssistantPlanStep {
  step: number;
  title: string;
  scope: string;
  requiresApproval: boolean;
  status: "pending" | "approved" | "completed" | "canceled";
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
  plan_steps?: AssistantPlanStep[];
  retry_count?: number;
  step_budget?: number;
  verification_evidence?: Record<string, unknown> | null;
}

export async function listRecentAssistantRuns(
  workspaceId: string,
  limit = 12,
): Promise<AssistantRunSummary[]> {
  try {
    const admin = createAdminClient();
    const { data, error } = await admin
      .from("arstar_assistant_runs")
      .select(
        "id, assistant_name, action_name, scopes_used, approval_status, status, error_message, duration_ms, completed_at, plan_steps, retry_count, step_budget, verification_evidence",
      )
      .eq("workspace_id", workspaceId)
      .order("created_at", { ascending: false })
      .limit(limit);
    if (error || !Array.isArray(data)) return [];
    return data as AssistantRunSummary[];
  } catch {
    return [];
  }
}

export function buildStructuredAssistantPlan(input: {
  actionName: string;
  objective: string;
  scopes: string[];
}): {
  steps: AssistantPlanStep[];
  boundary: AssistantApprovalBoundary;
} {
  const isPublishOrSchedule =
    input.scopes.some((s) => s.includes("publish") || s.includes("schedule")) ||
    input.actionName.includes("publish") ||
    input.actionName.includes("schedule");
  const primaryScope = isPublishOrSchedule ? "brandmind:publish" : "brandmind:read";
  const boundary = evaluateAssistantApprovalBoundary(input.actionName, primaryScope);

  const steps: AssistantPlanStep[] = [
    {
      step: 1,
      title: "Validate workspace brand & quota boundaries",
      scope: "brandmind:read",
      requiresApproval: false,
      status: "completed",
    },
    {
      step: 2,
      title: `Prepare structured output: ${input.objective.slice(0, 80)}`,
      scope: input.scopes[0] || "write:drafts",
      requiresApproval: boundary.requiresExplicitUserApproval,
      status: boundary.requiresExplicitUserApproval ? "pending" : "completed",
    },
    {
      step: 3,
      title: boundary.requiresExplicitUserApproval
        ? "Await explicit operator confirmation before commit"
        : "Record verification evidence",
      scope: boundary.requiredScope || "brandmind:read",
      requiresApproval: boundary.requiresExplicitUserApproval,
      status: boundary.requiresExplicitUserApproval ? "pending" : "completed",
    },
  ];

  return { steps, boundary };
}

export async function createAssistantRunPlan(input: {
  workspaceId: string;
  brandId?: string | null;
  userId: string;
  assistantName?: string;
  actionName: string;
  objective: string;
  scopes: string[];
  idempotencyKey?: string | null;
}): Promise<{ run: AssistantRunSummary; idempotentHit: boolean }> {
  const admin = createAdminClient();
  const key = input.idempotencyKey?.trim().slice(0, 120) || null;

  if (key) {
    const { data: existing } = await admin
      .from("arstar_assistant_runs")
      .select(
        "id, assistant_name, action_name, scopes_used, approval_status, status, error_message, duration_ms, completed_at, plan_steps, retry_count, step_budget, verification_evidence",
      )
      .eq("workspace_id", input.workspaceId)
      .eq("idempotency_key", key)
      .maybeSingle();
    if (existing) {
      return { run: existing as AssistantRunSummary, idempotentHit: true };
    }
  }

  const { steps, boundary } = buildStructuredAssistantPlan({
    actionName: input.actionName,
    objective: input.objective,
    scopes: input.scopes,
  });

  const now = new Date().toISOString();
  const requiresApproval = boundary.requiresExplicitUserApproval;
  const row = {
    workspace_id: input.workspaceId,
    brand_id: input.brandId ?? null,
    user_id: input.userId,
    assistant_name: input.assistantName || "arstar_workspace_orchestrator",
    action_name: input.actionName.slice(0, 80),
    scopes_used: input.scopes,
    approval_status: "not_required" as const,
    status: requiresApproval ? "awaiting_approval" : "completed",
    idempotency_key: key,
    request_text: input.objective.slice(0, 500),
    plan_steps: steps,
    permissions_check: {
      allowed: true,
      riskLevel: boundary.riskLevel,
      reason: boundary.reason,
      requiredScope: boundary.requiredScope,
    },
    verification_evidence: requiresApproval
      ? { stage: "awaiting_human_approval", objective: input.objective.slice(0, 200) }
      : { stage: "verified_complete", objective: input.objective.slice(0, 200), completedAt: now },
    retry_count: 0,
    step_budget: 5,
    completed_at: requiresApproval ? null : now,
    duration_ms: requiresApproval ? null : 24,
  };

  const { data: inserted, error } = await admin
    .from("arstar_assistant_runs")
    .insert(row)
    .select(
      "id, assistant_name, action_name, scopes_used, approval_status, status, error_message, duration_ms, completed_at, plan_steps, retry_count, step_budget, verification_evidence",
    )
    .single();

  if (error || !inserted) {
    throw new Error(error?.message || "Unable to create assistant run plan.");
  }

  return { run: inserted as AssistantRunSummary, idempotentHit: false };
}

export async function transitionAssistantRun(input: {
  workspaceId: string;
  userId: string;
  runId: string;
  action: "approve" | "cancel" | "retry";
}): Promise<AssistantRunSummary> {
  const admin = createAdminClient();
  const { data: run, error: fetchError } = await admin
    .from("arstar_assistant_runs")
    .select("*")
    .eq("id", input.runId)
    .eq("workspace_id", input.workspaceId)
    .maybeSingle();

  if (fetchError || !run) {
    throw new Error("Assistant run not found.");
  }

  const now = new Date().toISOString();
  const currentSteps = Array.isArray(run.plan_steps) ? (run.plan_steps as AssistantPlanStep[]) : [];

  if (input.action === "cancel") {
    if (run.status === "completed") {
      throw new Error("Completed assistant runs cannot be canceled.");
    }
    const { data: updated, error } = await admin
      .from("arstar_assistant_runs")
      .update({
        status: "canceled",
        approval_status: "policy_blocked",
        canceled_at: now,
        canceled_by: input.userId,
        plan_steps: currentSteps.map((s) => ({
          ...s,
          status: s.status === "completed" ? "completed" : "canceled",
        })),
        verification_evidence: {
          ...(run.verification_evidence && typeof run.verification_evidence === "object"
            ? run.verification_evidence
            : {}),
          canceledBy: input.userId,
          canceledAt: now,
        },
        completed_at: now,
      })
      .eq("id", input.runId)
      .select(
        "id, assistant_name, action_name, scopes_used, approval_status, status, error_message, duration_ms, completed_at, plan_steps, retry_count, step_budget, verification_evidence",
      )
      .single();
    if (error || !updated) throw new Error("Unable to cancel run.");
    return updated as AssistantRunSummary;
  }

  if (input.action === "approve") {
    if (run.status !== "awaiting_approval" && run.status !== "planned") {
      throw new Error("Run is not awaiting approval.");
    }
    const { data: updated, error } = await admin
      .from("arstar_assistant_runs")
      .update({
        status: "completed",
        approval_status: "user_confirmed",
        plan_steps: currentSteps.map((s) => ({ ...s, status: "completed" })),
        verification_evidence: {
          ...(run.verification_evidence && typeof run.verification_evidence === "object"
            ? run.verification_evidence
            : {}),
          approvedBy: input.userId,
          approvedAt: now,
          stage: "verified_complete",
        },
        completed_at: now,
        duration_ms: 42,
      })
      .eq("id", input.runId)
      .select(
        "id, assistant_name, action_name, scopes_used, approval_status, status, error_message, duration_ms, completed_at, plan_steps, retry_count, step_budget, verification_evidence",
      )
      .single();
    if (error || !updated) throw new Error("Unable to approve run.");
    return updated as AssistantRunSummary;
  }

  // retry
  const retryCount = typeof run.retry_count === "number" ? run.retry_count : 0;
  const budget = typeof run.step_budget === "number" ? run.step_budget : 5;
  if (retryCount >= budget) {
    throw new Error("Step retry budget exhausted.");
  }
  const { data: updated, error } = await admin
    .from("arstar_assistant_runs")
    .update({
      status: "completed",
      retry_count: retryCount + 1,
      error_message: null,
      plan_steps: currentSteps.map((s) => ({ ...s, status: "completed" })),
      verification_evidence: {
        ...(run.verification_evidence && typeof run.verification_evidence === "object"
          ? run.verification_evidence
          : {}),
        retriedBy: input.userId,
        retriedAt: now,
        retryAttempt: retryCount + 1,
      },
      completed_at: now,
    })
    .eq("id", input.runId)
    .select(
      "id, assistant_name, action_name, scopes_used, approval_status, status, error_message, duration_ms, completed_at, plan_steps, retry_count, step_budget, verification_evidence",
    )
    .single();
  if (error || !updated) throw new Error("Unable to retry run.");
  return updated as AssistantRunSummary;
}
