import { describe, expect, it } from "vitest";
import {
  getSyntheticPilotWorkflowById,
  getSyntheticPilotWorkflows,
  simulateStepProgression,
} from "./synthetic-demos";

describe("synthetic pilot workflows", () => {
  it("provides 3 distinct synthetic pilot demonstrations with non-empty steps", () => {
    const workflows = getSyntheticPilotWorkflows();
    expect(workflows).toHaveLength(3);
    for (const wf of workflows) {
      expect(wf.syntheticMarker).toBe(true);
      expect(wf.steps.length).toBeGreaterThanOrEqual(4);
      expect(wf.code).toMatch(/^PILOT-0[1-3]$/);
    }
  });

  it("reflects real blocked provider readiness in Workflow 1", () => {
    const wf1 = getSyntheticPilotWorkflowById("ideation-brand-brain-publish");
    expect(wf1).not.toBeNull();
    const preflightStep = wf1?.steps.find((s) => s.stepNumber === 4);
    expect(preflightStep?.status).toBe("blocked_as_designed");
    expect(preflightStep?.outputPreview.instagramAllowed).toBe(true);
    expect(String(preflightStep?.outputPreview.tiktokBlockedReason).length).toBeGreaterThan(5);
  });

  it("reflects needs_review safe quarantine and recovery in Workflow 2", () => {
    const wf2 = getSyntheticPilotWorkflowById("uncertain-publish-recovery");
    expect(wf2).not.toBeNull();
    expect(wf2?.steps[0]?.outputPreview.targetStatus).toBe("needs_review");
    expect(wf2?.steps[0]?.outputPreview.autoRetrySuppressed).toBe(true);
    expect(wf2?.steps[wf2.steps.length - 1]?.outputPreview.aggregateStatus).toBe("published");
  });

  it("enforces autoPublishAllowed=false on MCP AI workflow in Workflow 3", () => {
    const wf3 = getSyntheticPilotWorkflowById("mcp-ai-crm-followup");
    expect(wf3).not.toBeNull();
    expect(wf3?.steps[0]?.outputPreview.autoPublishAllowed).toBe(false);
    expect(wf3?.steps[1]?.outputPreview.savedStatus).toBe("draft");
  });

  it("clamps interactive step progression cleanly", () => {
    const [wf1] = getSyntheticPilotWorkflows();
    expect(simulateStepProgression(wf1, 0).completedCount).toBe(1);
    expect(simulateStepProgression(wf1, 99).isComplete).toBe(true);
  });
});
