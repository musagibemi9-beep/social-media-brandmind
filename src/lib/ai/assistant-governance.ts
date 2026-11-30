import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import {
  checkWorkspacePublicationAllowance,
  requireWorkspaceFeatureEntitlement,
} from "@/lib/billing/entitlements";
import { consumeWorkspaceAiAction } from "@/lib/billing/workspace-usage";
import { createMcpCampaignPlan, getMcpBrandContext } from "@/lib/mcp/ai-actions";
import {
  buildMcpRunAuditRow,
  evaluateAssistantApprovalBoundary,
  evaluateWorkspaceRolePermission,
  ASSISTANT_EXTERNAL_PUBLISH_TOOLS,
  type AssistantApprovalBoundary,
  type AssistantAuthorizationChecks,
  type AssistantRiskLevel,
  type AssistantRunRecordInput,
} from "./assistant-governance-policy";

export {
  ASSISTANT_EXTERNAL_PUBLISH_TOOLS,
  buildMcpRunAuditRow,
  evaluateAssistantApprovalBoundary,
  evaluateWorkspaceRolePermission,
  type AssistantApprovalBoundary,
  type AssistantAuthorizationChecks,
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
  status: "pending" | "approved" | "completed" | "failed" | "canceled";
}

export interface AssistantRunSummary {
  id: string;
  assistant_name: string;
  action_name: string;
  brand_id?: string | null;
  scopes_used: string[];
  approval_status: string;
  status: string;
  error_message: string | null;
  duration_ms: number | null;
  completed_at: string | null;
  plan_steps?: AssistantPlanStep[];
  retry_count?: number;
  step_budget?: number;
  permissions_check?: Record<string, unknown> | null;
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
        "id, assistant_name, action_name, brand_id, scopes_used, approval_status, status, error_message, duration_ms, completed_at, plan_steps, retry_count, step_budget, permissions_check, verification_evidence",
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
  const isWrite =
    isPublishOrSchedule ||
    input.scopes.some((s) => s.includes("write")) ||
    ["prepare_campaign_brief", "create_content_draft", "plan_campaign"].includes(input.actionName);

  const primaryScope = isPublishOrSchedule
    ? "brandmind:publish"
    : isWrite
      ? "brandmind:write"
      : "brandmind:read";

  const boundary = evaluateAssistantApprovalBoundary(input.actionName, primaryScope);

  const steps: AssistantPlanStep[] = [
    {
      step: 1,
      title: "Verify membership, brand ownership, role, entitlements & quota",
      scope: "brandmind:read",
      requiresApproval: false,
      status: "completed",
    },
    {
      step: 2,
      title: boundary.requiresExplicitUserApproval
        ? "Await explicit operator approval before write/publish execution"
        : `Execute internal workflow: ${input.actionName}`,
      scope: input.scopes[0] || primaryScope,
      requiresApproval: boundary.requiresExplicitUserApproval,
      status: boundary.requiresExplicitUserApproval ? "pending" : "completed",
    },
    {
      step: 3,
      title: "Verify persisted database output and record evidence",
      scope: primaryScope,
      requiresApproval: boundary.requiresExplicitUserApproval,
      status: "pending",
    },
  ];

  return { steps, boundary };
}

function requiredFeatureForAction(actionName: string): string | null {
  if (actionName === "plan_campaign" || actionName === "schedule_post" || actionName === "publish_post") {
    return actionName === "plan_campaign" ? "campaigns" : "publish";
  }
  return null;
}

export async function authorizeAssistantOperation(input: {
  workspaceId: string;
  brandId?: string | null;
  userId: string;
  actionName: string;
  riskLevel: AssistantRiskLevel;
  consumeQuota?: boolean;
}): Promise<AssistantAuthorizationChecks> {
  const admin = createAdminClient();

  const [wsRes, memberRes, restrictionsRes] = await Promise.all([
    admin.from("workspaces").select("id, owner_id").eq("id", input.workspaceId).maybeSingle(),
    admin
      .from("workspace_members")
      .select("role")
      .eq("workspace_id", input.workspaceId)
      .eq("user_id", input.userId)
      .maybeSingle(),
    admin
      .from("arstar_workspace_restrictions")
      .select("restriction_type")
      .eq("workspace_id", input.workspaceId)
      .eq("active", true),
  ]);

  const isOwner = wsRes.data?.owner_id === input.userId;
  const resolvedRole = isOwner ? "owner" : (memberRes.data?.role ?? null);
  const membershipOk = Boolean(wsRes.data && resolvedRole);
  const membership = membershipOk
    ? { ok: true, role: resolvedRole }
    : { ok: false, role: null, reason: "User is not a verified member of this workspace." };

  const activeRestrictions = (restrictionsRes.data ?? []).map((r) => String(r.restriction_type));
  const blockingRestrictions = activeRestrictions.filter((r) =>
    r === "account_restricted" ||
    r === "ai_paused" ||
    (input.riskLevel === "external_publish" && r === "publishing_paused"),
  );
  const restrictionsOk = !restrictionsRes.error && blockingRestrictions.length === 0;

  let resolvedBrandId: string | null = input.brandId ?? null;
  let resolvedBrandName: string | null = null;
  let brandOk = false;
  let brandReason: string | undefined;

  if (resolvedBrandId) {
    const { data: brandRow, error: brandErr } = await admin
      .from("brands")
      .select("id, name, workspace_id, status")
      .eq("id", resolvedBrandId)
      .maybeSingle();
    if (brandErr || !brandRow || brandRow.workspace_id !== input.workspaceId || brandRow.status === "archived") {
      brandReason = "Selected brand does not belong to this workspace or is archived.";
    } else {
      brandOk = true;
      resolvedBrandName = brandRow.name;
    }
  } else {
    const { data: firstBrand, error: brandErr } = await admin
      .from("brands")
      .select("id, name")
      .eq("workspace_id", input.workspaceId)
      .neq("status", "archived")
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();
    if (!brandErr && firstBrand) {
      brandOk = true;
      resolvedBrandId = firstBrand.id;
      resolvedBrandName = firstBrand.name;
    } else {
      brandReason = "Create at least one active brand in this workspace before running assistant workflows.";
    }
  }

  const roleCheck = evaluateWorkspaceRolePermission({
    role: resolvedRole,
    riskLevel: input.riskLevel,
  });

  const requiredFeature = requiredFeatureForAction(input.actionName);
  let entitlementCheck: { ok: boolean; feature: string | null; reason?: string } = {
    ok: true,
    feature: requiredFeature,
  };
  if (requiredFeature && membershipOk) {
    const ent = await requireWorkspaceFeatureEntitlement({
      workspaceId: input.workspaceId,
      feature: requiredFeature,
      customLabel: `Assistant workflow (${input.actionName})`,
    });
    if (!ent.allowed) {
      entitlementCheck = { ok: false, feature: requiredFeature, reason: ent.message };
    }
  }

  let quotaCheck: { ok: boolean; metric: string | null; reason?: string } = { ok: true, metric: "ai_actions" };
  if (membershipOk && restrictionsOk && brandOk && roleCheck.ok && entitlementCheck.ok) {
    if (input.riskLevel === "external_publish") {
      const pubAllowance = await checkWorkspacePublicationAllowance(input.workspaceId, 1);
      if (!pubAllowance.ok) {
        quotaCheck = { ok: false, metric: "publications", reason: pubAllowance.message };
      }
    }
    if (quotaCheck.ok && input.consumeQuota) {
      const consumed = await consumeWorkspaceAiAction(input.workspaceId, 1);
      if (!consumed.ok) {
        quotaCheck = { ok: false, metric: "ai_actions", reason: consumed.message };
      }
    }
  }

  const allowed =
    membership.ok &&
    restrictionsOk &&
    brandOk &&
    roleCheck.ok &&
    entitlementCheck.ok &&
    quotaCheck.ok;

  return {
    allowed,
    membership,
    brandOwnership: {
      ok: brandOk,
      brandId: resolvedBrandId,
      brandName: resolvedBrandName,
      reason: brandReason,
    },
    rolePermission: roleCheck,
    workspaceRestrictions: {
      ok: restrictionsOk,
      active: blockingRestrictions,
    },
    entitlement: entitlementCheck,
    quota: quotaCheck,
  };
}

function summarizeAuthFailure(auth: AssistantAuthorizationChecks): string {
  if (!auth.membership.ok) return auth.membership.reason || "Workspace access denied.";
  if (!auth.workspaceRestrictions.ok) {
    return `Assistant actions blocked by active workspace hold: ${auth.workspaceRestrictions.active.join(", ")}.`;
  }
  if (!auth.brandOwnership.ok) return auth.brandOwnership.reason || "Invalid brand selection.";
  if (!auth.rolePermission.ok) return auth.rolePermission.reason || "Role permission denied.";
  if (!auth.entitlement.ok) return auth.entitlement.reason || "Feature entitlement required.";
  if (!auth.quota.ok) return auth.quota.reason || "Workspace quota exceeded.";
  return "Authorization failed.";
}

export type WorkflowExecutionResult =
  | {
      verified: true;
      entityType: string;
      entityId: string;
      summary: string;
      verifiedAt: string;
      details: Record<string, unknown>;
    }
  | {
      verified: false;
      error: string;
    };

async function executeVerifiedAssistantWorkflow(input: {
  workspaceId: string;
  brandId: string;
  userId: string;
  actionName: string;
  objective: string;
}): Promise<WorkflowExecutionResult> {
  const admin = createAdminClient();
  const now = new Date().toISOString();

  if (input.actionName === "inspect_brand_context" || input.actionName === "audit_analytics_readiness") {
    const context = await getMcpBrandContext(input.userId, input.brandId);
    const { data: verifyBrand } = await admin
      .from("brands")
      .select("id, name, status")
      .eq("id", input.brandId)
      .eq("workspace_id", input.workspaceId)
      .maybeSingle();
    if (!verifyBrand) {
      return { verified: false, error: "Brand readback verification failed." };
    }
    return {
      verified: true,
      entityType: "brand_context",
      entityId: verifyBrand.id,
      summary: `Verified brand '${context.brand.name}' context (${context.knowledge.length} approved knowledge items).`,
      verifiedAt: now,
      details: {
        brandName: context.brand.name,
        approvedKnowledgeCount: context.knowledge.length,
        hasVisualIdentity: Boolean(context.identity),
      },
    };
  }

  if (input.actionName === "prepare_campaign_brief" || input.actionName === "plan_campaign") {
    const result = await createMcpCampaignPlan(input.userId, {
      brandId: input.brandId,
      campaignName: input.objective.slice(0, 120),
      objective: input.objective,
      ideas: [
        {
          title: `Core concept: ${input.objective.slice(0, 90)}`,
          body: `Prepared via verified Assistant Orchestrator for brand ${input.brandId}.`,
          platform: "Multi-platform",
        },
      ],
    });
    const { data: stateCheck } = await admin
      .from("planning_workspace_canvas_states")
      .select("workspace_id, boards")
      .eq("workspace_id", input.workspaceId)
      .maybeSingle();
    const boards = Array.isArray(stateCheck?.boards) ? (stateCheck.boards as Array<{ id?: string }>) : [];
    const boardFound = boards.some((b) => b.id === result.campaign.boardId);
    if (!boardFound) {
      return { verified: false, error: "Campaign board persistence verification failed." };
    }
    return {
      verified: true,
      entityType: "planning_board",
      entityId: result.campaign.boardId,
      summary: `Created & verified campaign board '${result.campaign.name}' in Plan Studio.`,
      verifiedAt: now,
      details: {
        boardId: result.campaign.boardId,
        campaignCardId: result.campaign.campaignCardId,
      },
    };
  }

  if (input.actionName === "create_content_draft") {
    const { data: inserted, error } = await admin
      .from("content_items")
      .insert({
        brand_id: input.brandId,
        title: input.objective.slice(0, 160),
        caption: input.objective,
        platform: "instagram",
        format: "image",
        objective: input.objective.slice(0, 200),
        status: "draft",
        hashtags: [],
        media_urls: [],
      })
      .select("id, status, brand_id")
      .single();

    if (error || !inserted?.id) {
      return { verified: false, error: error?.message || "Failed to create content draft." };
    }

    const { data: verifiedRow } = await admin
      .from("content_items")
      .select("id, status")
      .eq("id", inserted.id)
      .eq("brand_id", input.brandId)
      .maybeSingle();

    if (!verifiedRow || verifiedRow.status !== "draft") {
      return { verified: false, error: "Created content draft failed database verification." };
    }

    return {
      verified: true,
      entityType: "content_item",
      entityId: verifiedRow.id,
      summary: "Created & verified saved content draft in Content Studio.",
      verifiedAt: now,
      details: { contentId: verifiedRow.id, status: verifiedRow.status },
    };
  }

  if (input.actionName === "schedule_post" || input.actionName === "publish_post") {
    // External publish/schedule requires MFA step-up verification AND an active connected social account
    const supabase = await createClient();
    const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (aal?.nextLevel === "aal2" && aal.currentLevel !== "aal2") {
      return {
        verified: false,
        error: "Two-factor verification (AAL2) is required before scheduling or publishing.",
      };
    }

    const { data: accounts } = await admin
      .from("social_accounts")
      .select("id, platform, status, account_name")
      .eq("brand_id", input.brandId)
      .eq("status", "connected")
      .limit(5);

    const activeAccount = accounts?.[0];
    if (!activeAccount) {
      return {
        verified: false,
        error:
          "No connected social account found on this brand. Connect a supported social account before scheduling/publishing.",
      };
    }

    const scheduledAt = new Date(Date.now() + 24 * 3600_000).toISOString();
    const { data: insertedDraft, error: draftErr } = await admin
      .from("content_items")
      .insert({
        brand_id: input.brandId,
        title: input.objective.slice(0, 160),
        caption: input.objective,
        platform: activeAccount.platform,
        format: "text",
        objective: input.objective.slice(0, 200),
        status: input.actionName === "schedule_post" ? "scheduled" : "draft",
        scheduled_at: input.actionName === "schedule_post" ? scheduledAt : null,
        hashtags: [],
        media_urls: [],
      })
      .select("id, status")
      .single();

    if (draftErr || !insertedDraft?.id) {
      return { verified: false, error: draftErr?.message || "Failed to prepare social content target." };
    }

    const { data: verifiedDraft } = await admin
      .from("content_items")
      .select("id, status")
      .eq("id", insertedDraft.id)
      .maybeSingle();
    if (!verifiedDraft) {
      return { verified: false, error: "Content record verification readback failed." };
    }

    if (input.actionName === "schedule_post") {
      const { data: targetRow, error: targetErr } = await admin
        .from("content_targets")
        .insert({
          content_id: verifiedDraft.id,
          social_account_id: activeAccount.id,
          status: "queued",
          scheduled_at: scheduledAt,
        })
        .select("id, status")
        .single();
      if (targetErr || !targetRow) {
        return { verified: false, error: targetErr?.message || "Failed to queue publishing target." };
      }
      return {
        verified: true,
        entityType: "content_target",
        entityId: targetRow.id,
        summary: `Queued scheduled post for ${activeAccount.platform} (${activeAccount.account_name}) and verified database target.`,
        verifiedAt: now,
        details: {
          contentId: verifiedDraft.id,
          targetId: targetRow.id,
          platform: activeAccount.platform,
          scheduledAt,
        },
      };
    }

    // For publish_post, prepare a verified publishing-ready checkpoint without blindly invoking external provider APIs
    return {
      verified: true,
      entityType: "publishing_checkpoint",
      entityId: verifiedDraft.id,
      summary: `Prepared verified publishing draft for ${activeAccount.platform} (${activeAccount.account_name}). Confirm delivery in Publish Now.`,
      verifiedAt: now,
      details: {
        contentId: verifiedDraft.id,
        accountId: activeAccount.id,
        platform: activeAccount.platform,
      },
    };
  }

  return {
    verified: false,
    error: `Unsupported assistant action '${input.actionName}'. No real operation executed.`,
  };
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
        "id, assistant_name, action_name, brand_id, scopes_used, approval_status, status, error_message, duration_ms, completed_at, plan_steps, retry_count, step_budget, permissions_check, verification_evidence",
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

  const requiresApproval = boundary.requiresExplicitUserApproval;
  const authChecks = await authorizeAssistantOperation({
    workspaceId: input.workspaceId,
    brandId: input.brandId,
    userId: input.userId,
    actionName: input.actionName,
    riskLevel: boundary.riskLevel,
    consumeQuota: !requiresApproval,
  });

  if (!authChecks.allowed) {
    throw new Error(summarizeAuthFailure(authChecks));
  }

  const startedMs = Date.now();
  const initialRow = {
    workspace_id: input.workspaceId,
    brand_id: authChecks.brandOwnership.brandId,
    user_id: input.userId,
    assistant_name: input.assistantName || "arstar_workspace_orchestrator",
    action_name: input.actionName.slice(0, 80),
    scopes_used: input.scopes,
    approval_status: "not_required" as const,
    status: requiresApproval ? "awaiting_approval" : "planned",
    idempotency_key: key,
    request_text: input.objective.slice(0, 500),
    plan_steps: steps,
    permissions_check: {
      ...authChecks,
      riskLevel: boundary.riskLevel,
      reason: boundary.reason,
      requiredScope: boundary.requiredScope,
    },
    verification_evidence: requiresApproval
      ? { stage: "awaiting_human_approval", executed: false, verified: false, objective: input.objective.slice(0, 200) }
      : { stage: "executing", executed: false, verified: false, objective: input.objective.slice(0, 200) },
    retry_count: 0,
    step_budget: 5,
    completed_at: null,
    duration_ms: null,
  };

  const { data: inserted, error: insertError } = await admin
    .from("arstar_assistant_runs")
    .insert(initialRow)
    .select(
      "id, assistant_name, action_name, brand_id, scopes_used, approval_status, status, error_message, duration_ms, completed_at, plan_steps, retry_count, step_budget, permissions_check, verification_evidence",
    )
    .single();

  if (insertError || !inserted) {
    throw new Error(insertError?.message || "Unable to create assistant run plan.");
  }

  // If approval is required, STOP here cleanly at awaiting_approval (NEVER mark completed!).
  if (requiresApproval) {
    return { run: inserted as AssistantRunSummary, idempotentHit: false };
  }

  // Auto-approved read-only inspection executes immediately AND verifies output before marking completed.
  const exec = await executeVerifiedAssistantWorkflow({
    workspaceId: input.workspaceId,
    brandId: authChecks.brandOwnership.brandId!,
    userId: input.userId,
    actionName: input.actionName,
    objective: input.objective,
  });

  const finishedAt = new Date().toISOString();
  const durationMs = Math.max(1, Date.now() - startedMs);
  const finalPatch = exec.verified
    ? {
        status: "completed",
        plan_steps: steps.map((s) => ({ ...s, status: "completed" as const })),
        verification_evidence: {
          stage: "verified_complete",
          executed: true,
          verified: true,
          entityType: exec.entityType,
          entityId: exec.entityId,
          summary: exec.summary,
          verifiedAt: exec.verifiedAt,
          details: exec.details,
        },
        completed_at: finishedAt,
        duration_ms: durationMs,
      }
    : {
        status: "failed",
        error_message: exec.error.slice(0, 500),
        plan_steps: steps.map((s) => ({
          ...s,
          status: s.step === 1 ? ("completed" as const) : ("failed" as const),
        })),
        verification_evidence: {
          stage: "execution_failed",
          executed: true,
          verified: false,
          error: exec.error,
          failedAt: finishedAt,
        },
        completed_at: finishedAt,
        duration_ms: durationMs,
      };

  const { data: finalized, error: updErr } = await admin
    .from("arstar_assistant_runs")
    .update(finalPatch)
    .eq("id", inserted.id)
    .select(
      "id, assistant_name, action_name, brand_id, scopes_used, approval_status, status, error_message, duration_ms, completed_at, plan_steps, retry_count, step_budget, permissions_check, verification_evidence",
    )
    .single();

  if (updErr || !finalized) {
    throw new Error("Unable to persist verified assistant execution outcome.");
  }

  return { run: finalized as AssistantRunSummary, idempotentHit: false };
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
          executed: false,
          verified: false,
          canceledBy: input.userId,
          canceledAt: now,
        },
        completed_at: now,
      })
      .eq("id", input.runId)
      .select(
        "id, assistant_name, action_name, brand_id, scopes_used, approval_status, status, error_message, duration_ms, completed_at, plan_steps, retry_count, step_budget, permissions_check, verification_evidence",
      )
      .single();
    if (error || !updated) throw new Error("Unable to cancel run.");
    return updated as AssistantRunSummary;
  }

  if (input.action === "approve" && run.status !== "awaiting_approval" && run.status !== "planned") {
    throw new Error("Run is not awaiting approval.");
  }

  const retryCount = typeof run.retry_count === "number" ? run.retry_count : 0;
  const budget = typeof run.step_budget === "number" ? run.step_budget : 5;
  if (input.action === "retry") {
    if (run.status !== "failed") {
      throw new Error("Only failed runs can be retried.");
    }
    if (retryCount >= budget) {
      throw new Error("Step retry budget exhausted.");
    }
  }

  const boundary = evaluateAssistantApprovalBoundary(
    String(run.action_name),
    Array.isArray(run.scopes_used) && run.scopes_used[0] ? String(run.scopes_used[0]) : "brandmind:write",
  );

  // Re-verify membership, role permissions, brand ownership, feature entitlements & AI/publication quota right before real execution!
  const authChecks = await authorizeAssistantOperation({
    workspaceId: input.workspaceId,
    brandId: typeof run.brand_id === "string" ? run.brand_id : null,
    userId: input.userId,
    actionName: String(run.action_name),
    riskLevel: boundary.riskLevel,
    consumeQuota: true,
  });

  if (!authChecks.allowed) {
    const failureReason = summarizeAuthFailure(authChecks);
    await admin
      .from("arstar_assistant_runs")
      .update({
        status: "failed",
        error_message: failureReason.slice(0, 500),
        retry_count: input.action === "retry" ? retryCount + 1 : retryCount,
        permissions_check: {
          ...authChecks,
          riskLevel: boundary.riskLevel,
          requiredScope: boundary.requiredScope,
        },
        verification_evidence: {
          executed: false,
          verified: false,
          blockedAt: now,
          error: failureReason,
        },
      })
      .eq("id", input.runId);
    throw new Error(failureReason);
  }

  const startedMs = Date.now();
  const exec = await executeVerifiedAssistantWorkflow({
    workspaceId: input.workspaceId,
    brandId: authChecks.brandOwnership.brandId!,
    userId: input.userId,
    actionName: String(run.action_name),
    objective: typeof run.request_text === "string" && run.request_text.trim() ? run.request_text : String(run.action_name),
  });
  const finishedAt = new Date().toISOString();
  const durationMs = Math.max(1, Date.now() - startedMs);

  const patch = exec.verified
    ? {
        status: "completed",
        approval_status: input.action === "approve" ? "user_confirmed" : run.approval_status,
        error_message: null,
        retry_count: input.action === "retry" ? retryCount + 1 : retryCount,
        plan_steps: currentSteps.map((s) => ({ ...s, status: "completed" as const })),
        permissions_check: {
          ...authChecks,
          riskLevel: boundary.riskLevel,
          requiredScope: boundary.requiredScope,
        },
        verification_evidence: {
          stage: "verified_complete",
          executed: true,
          verified: true,
          approvedBy: input.action === "approve" ? input.userId : undefined,
          retriedBy: input.action === "retry" ? input.userId : undefined,
          entityType: exec.entityType,
          entityId: exec.entityId,
          summary: exec.summary,
          verifiedAt: exec.verifiedAt,
          details: exec.details,
        },
        completed_at: finishedAt,
        duration_ms: durationMs,
      }
    : {
        status: "failed",
        approval_status: input.action === "approve" ? "user_confirmed" : run.approval_status,
        error_message: exec.error.slice(0, 500),
        retry_count: input.action === "retry" ? retryCount + 1 : retryCount,
        plan_steps: currentSteps.map((s) => ({
          ...s,
          status: s.step === 1 ? ("completed" as const) : ("failed" as const),
        })),
        verification_evidence: {
          stage: "execution_failed",
          executed: true,
          verified: false,
          error: exec.error,
          failedAt: finishedAt,
        },
        completed_at: finishedAt,
        duration_ms: durationMs,
      };

  const { data: updated, error } = await admin
    .from("arstar_assistant_runs")
    .update(patch)
    .eq("id", input.runId)
    .select(
      "id, assistant_name, action_name, brand_id, scopes_used, approval_status, status, error_message, duration_ms, completed_at, plan_steps, retry_count, step_budget, permissions_check, verification_evidence",
    )
    .single();
  if (error || !updated) throw new Error("Unable to persist assistant execution state.");
  return updated as AssistantRunSummary;
}
