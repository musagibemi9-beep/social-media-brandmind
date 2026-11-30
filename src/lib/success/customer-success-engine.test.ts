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
});
