export type CustomerSuccessSignals = {
  brandCount: number;
  connectedAccounts: number;
  draftCount: number;
  scheduledCount: number;
  recoveryIssuesCount: number;
  followupsDueCount: number;
  unapprovedKnowledgeCount: number;
  leadsWithoutOutcomeCount: number;
  aiUsagePct: number | null;
  storageUsagePct: number | null;
  goals?: string[];
  dismissedKeys?: string[];
};

export type SuccessRecommendation = {
  key: string;
  title: string;
  explanation: string;
  triggerSignal: string;
  isFreeOption: boolean;
  priority: "urgent" | "high" | "normal";
  actionLabel: string;
  actionHref: string;
};

export function generateCustomerSuccessRecommendations(signals: CustomerSuccessSignals): SuccessRecommendation[] {
  const dismissed = new Set(signals.dismissedKeys ?? []);
  const recs: SuccessRecommendation[] = [];

  if (signals.recoveryIssuesCount > 0) {
    recs.push({
      key: "resolve_publishing_exceptions",
      title: "Resolve queued or uncertain publishes",
      explanation: `${signals.recoveryIssuesCount} publishing item${signals.recoveryIssuesCount === 1 ? "" : "s"} need review or retry before audience momentum drops.`,
      triggerSignal: `recoveryIssuesCount=${signals.recoveryIssuesCount}`,
      isFreeOption: true,
      priority: "urgent",
      actionLabel: "Open recovery",
      actionHref: "/dashboard/publishing/recovery",
    });
  }

  if (signals.followupsDueCount > 0) {
    recs.push({
      key: "complete_due_followups",
      title: "Follow up on active customer inquiries",
      explanation: `${signals.followupsDueCount} customer follow-up${signals.followupsDueCount === 1 ? " is" : "s are"} due today in CRM.`,
      triggerSignal: `followupsDueCount=${signals.followupsDueCount}`,
      isFreeOption: true,
      priority: "urgent",
      actionLabel: "Review CRM",
      actionHref: "/dashboard/crm?view=followups",
    });
  }

  if (signals.unapprovedKnowledgeCount > 0) {
    recs.push({
      key: "approve_brand_knowledge",
      title: "Approve extracted Brand Intelligence facts",
      explanation: `${signals.unapprovedKnowledgeCount} knowledge note${signals.unapprovedKnowledgeCount === 1 ? "" : "s"} await review so drafts use accurate voice and offers.`,
      triggerSignal: `unapprovedKnowledgeCount=${signals.unapprovedKnowledgeCount}`,
      isFreeOption: true,
      priority: "high",
      actionLabel: "Review knowledge",
      actionHref: "/dashboard/intelligence",
    });
  }

  if (signals.brandCount > 0 && signals.draftCount > 0 && signals.scheduledCount === 0) {
    recs.push({
      key: "schedule_saved_drafts",
      title: "Schedule a saved draft using free Best-Time Insights",
      explanation: `You have ${signals.draftCount} saved draft${signals.draftCount === 1 ? "" : "s"} and nothing scheduled yet; manual scheduling and Best-Time Insights are included free.`,
      triggerSignal: `draftCount=${signals.draftCount},scheduledCount=0`,
      isFreeOption: true,
      priority: "high",
      actionLabel: "Open calendar",
      actionHref: "/dashboard/calendar",
    });
  }

  if (signals.leadsWithoutOutcomeCount > 0) {
    recs.push({
      key: "record_lead_outcomes",
      title: "Record business outcomes on open CRM leads",
      explanation: `${signals.leadsWithoutOutcomeCount} lead${signals.leadsWithoutOutcomeCount === 1 ? " lacks" : "s lack"} a confirmed outcome (quote, booking, sale, or lost reason) in free CRM tracking.`,
      triggerSignal: `leadsWithoutOutcomeCount=${signals.leadsWithoutOutcomeCount}`,
      isFreeOption: true,
      priority: "normal",
      actionLabel: "Open CRM",
      actionHref: "/dashboard/crm",
    });
  }

  if (signals.aiUsagePct !== null && signals.aiUsagePct >= 80) {
    recs.push({
      key: "switch_to_browser_local_ai",
      title: "Use free browser-local AI writer to preserve cloud quota",
      explanation: `Workspace cloud AI actions are at ${signals.aiUsagePct}%. On-device browser writing stays free with zero usage deduction.`,
      triggerSignal: `aiUsagePct=${signals.aiUsagePct}`,
      isFreeOption: true,
      priority: "high",
      actionLabel: "Open Content Studio",
      actionHref: "/dashboard/content-studio",
    });
  }

  if (signals.storageUsagePct !== null && signals.storageUsagePct >= 80) {
    recs.push({
      key: "clean_unused_media_or_expand",
      title: "Review storage usage before hitting capacity",
      explanation: `Media storage is at ${signals.storageUsagePct}%. Removing unused unreferenced drafts frees space free; optional 1–100 GB packs expand capacity without touching existing media.`,
      triggerSignal: `storageUsagePct=${signals.storageUsagePct}`,
      isFreeOption: false,
      priority: signals.storageUsagePct >= 95 ? "urgent" : "high",
      actionLabel: "Check usage",
      actionHref: "/dashboard/plans",
    });
  }

  // Strictly prioritize free options first within same priority, and filter out user-dismissed suggestions.
  const priorityOrder = { urgent: 0, high: 1, normal: 2 };
  return recs
    .filter((r) => !dismissed.has(r.key))
    .sort((a, b) => {
      if (priorityOrder[a.priority] !== priorityOrder[b.priority]) {
        return priorityOrder[a.priority] - priorityOrder[b.priority];
      }
      if (a.isFreeOption !== b.isFreeOption) return a.isFreeOption ? -1 : 1;
      return 0;
    })
    .slice(0, 4);
}
