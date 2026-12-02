import { describe, expect, it } from "vitest";
import { generateCustomerSuccessRecommendations } from "./customer-success-engine";

describe("Customer Success Engine", () => {
  it("triggers explainable recommendations from workflow signals, prioritizes free options, and honors dismissals", () => {
    const recs = generateCustomerSuccessRecommendations({
      brandCount: 1,
      connectedAccounts: 1,
      draftCount: 3,
      scheduledCount: 0,
      recoveryIssuesCount: 0,
      followupsDueCount: 2,
      unapprovedKnowledgeCount: 1,
      leadsWithoutOutcomeCount: 1,
      aiUsagePct: 85,
      storageUsagePct: 82,
      dismissedKeys: ["approve_brand_knowledge"],
    });

    expect(recs.some((r) => r.key === "approve_brand_knowledge")).toBe(false);
    expect(recs[0].key).toBe("complete_due_followups");
    expect(recs[0].isFreeOption).toBe(true);
    expect(recs[0].explanation).toContain("due today");
    expect(recs.some((r) => r.key === "switch_to_browser_local_ai")).toBe(true);
    expect(recs.length).toBeLessThanOrEqual(4);
  });

  it("incorporates user onboarding profile signals (role, goals, workflows, challenges) into next-step guidance", () => {
    const creatorRecs = generateCustomerSuccessRecommendations({
      brandCount: 1,
      connectedAccounts: 1,
      draftCount: 0,
      scheduledCount: 1,
      recoveryIssuesCount: 0,
      followupsDueCount: 0,
      unapprovedKnowledgeCount: 0,
      leadsWithoutOutcomeCount: 0,
      aiUsagePct: 10,
      storageUsagePct: 20,
      role: "creator",
      goals: ["design", "analytics"],
      preferredWorkflows: ["planning"],
      challenges: ["measuring"],
    });

    expect(creatorRecs.map((r) => r.key)).toContain("profile_design_studio_workflow");
    expect(creatorRecs.map((r) => r.key)).toContain("profile_plan_studio_map");
    expect(creatorRecs.map((r) => r.key)).toContain("profile_free_analytics_review");
    expect(creatorRecs.every((r) => r.isFreeOption)).toBe(true);
  });
});
