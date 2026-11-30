import { buildIntegrationReadinessMatrix } from "@/lib/integrations/integration-readiness-catalog";
import { buildProviderCapabilityMap } from "@/lib/social/provider-capabilities";

export type SyntheticWorkflowId =
  | "ideation-brand-brain-publish"
  | "uncertain-publish-recovery"
  | "mcp-ai-crm-followup";

export interface SyntheticStepSnapshot {
  stepNumber: number;
  title: string;
  actor: "Creator" | "System Guard" | "Operator" | "External AI (MCP)";
  moduleLabel: string;
  summary: string;
  status: "passed" | "blocked_as_designed" | "attention_raised" | "resolved";
  inputPreview: Record<string, string | number | boolean>;
  outputPreview: Record<string, string | number | boolean>;
}

export interface SyntheticPilotWorkflow {
  id: SyntheticWorkflowId;
  code: string;
  title: string;
  personaName: string;
  personaContext: string;
  syntheticMarker: true;
  outcomeSummary: string;
  steps: SyntheticStepSnapshot[];
}

function buildSyntheticReadinessLookup() {
  const capabilities = buildProviderCapabilityMap();
  const matrix = buildIntegrationReadinessMatrix({
    env: {
      metaConfigured: true,
      instagramDirectConfigured: true,
      linkedInConfigured: true,
      linkedInPagesEnabled: false,
      linkedInAnalyticsEnabled: true,
      xConfigured: true,
      blueskyConfigured: true,
      threadsConfigured: true,
      tiktokConfigured: true,
      youtubeConfigured: true,
      youtubePublishingEnabled: false,
      pinterestConfigured: false,
      pinterestPublishingEnabled: false,
      googleBusinessConfigured: false,
      whatsappWebhookConfigured: true,
      whatsappSignupConfigured: true,
      whatsappSignupEnabled: false,
      whatsappReceiverEnabled: false,
      canvaWorkspacePilotReady: true,
      canvaCredentialsConfigured: true,
      adobeWorkspacePilotReady: true,
      adobeCredentialsConfigured: true,
      driveWorkspacePilotReady: true,
      drivePersistentReady: true,
      oneDriveWorkspacePilotReady: false,
      oneDriveCredentialsConfigured: false,
      dropboxWorkspacePilotReady: true,
      mcpOAuthConfigured: true,
    },
    providerCapabilities: capabilities,
  });
  return new Map(matrix.map((item) => [item.key, item]));
}

function buildWorkflow1(): SyntheticPilotWorkflow {
  const readiness = buildSyntheticReadinessLookup();
  const igReadiness = readiness.get("instagram");
  const liReadiness = readiness.get("linkedin");
  const tiktokReadiness = readiness.get("tiktok");

  return {
    id: "ideation-brand-brain-publish",
    code: "PILOT-01",
    title: "Ideation to Brand Brain Approval & Multi-Channel Dispatch",
    personaName: "Kola Roasters Kampala",
    personaContext: "Specialty coffee roaster · Kampala, EAT (Africa/Kampala)",
    syntheticMarker: true,
    outcomeSummary:
      "Verified asset deduplication, Brand Brain review, and pre-flight provider gating before scheduling.",
    steps: [
      {
        stepNumber: 1,
        title: "Capture campaign idea",
        actor: "Creator",
        moduleLabel: "Plan Studio",
        summary: "Promote holiday roast card into a scheduled launch draft.",
        status: "passed",
        inputPreview: {
          ideaTitle: "Festive Single-Origin Pour-Over Drop",
          targetWindow: "2026-12-01 09:00 EAT",
        },
        outputPreview: {
          contentStatus: "draft",
          brandGuard: "active_brand_verified",
        },
      },
      {
        stepNumber: 2,
        title: "Approve Brand Brain voice item",
        actor: "Operator",
        moduleLabel: "Brand Intelligence",
        summary: "Approve one extracted sourcing claim before AI caption polish.",
        status: "passed",
        inputPreview: {
          unapprovedItems: 2,
          claimCheck: "Rwenzori washed lot harvest date",
        },
        outputPreview: {
          approvedItemsAdded: 1,
          remainingPending: 1,
        },
      },
      {
        stepNumber: 3,
        title: "Deduplicate launch artwork",
        actor: "System Guard",
        moduleLabel: "Media Registry",
        summary: "Second channel upload reuses canonical SHA-256 asset with zero extra quota.",
        status: "passed",
        inputPreview: {
          canonicalKey: "demo-kola/sha256/9c7a4f...e4b1.png",
          fileBytes: 1_840_220,
        },
        outputPreview: {
          deduplicated: true,
          incrementalStorageBytes: 0,
        },
      },
      {
        stepNumber: 4,
        title: "Pre-flight channel readiness gate",
        actor: "System Guard",
        moduleLabel: "Publishing Preflight",
        summary: "Allow Instagram & LinkedIn; block TikTok early due to pending app audit.",
        status: "blocked_as_designed",
        inputPreview: {
          requestedTargets: "instagram, linkedin, tiktok",
          instagramTier: igReadiness?.classification ?? "unknown",
          linkedinTier: liReadiness?.classification ?? "unknown",
        },
        outputPreview: {
          instagramAllowed: true,
          linkedinAllowed: true,
          tiktokBlockedReason: tiktokReadiness?.externalBlocker ?? "Provider audit pending",
        },
      },
      {
        stepNumber: 5,
        title: "Queue verified destinations",
        actor: "System Guard",
        moduleLabel: "Calendar",
        summary: "Two compliant targets enter the EAT queue; zero broken dispatches occur.",
        status: "resolved",
        inputPreview: {
          queuedCount: 2,
          timezone: "Africa/Kampala",
        },
        outputPreview: {
          contentStatus: "scheduled",
          blockedTargetsExcluded: 1,
        },
      },
    ],
  };
}

function buildWorkflow2(): SyntheticPilotWorkflow {
  return {
    id: "uncertain-publish-recovery",
    code: "PILOT-02",
    title: "Uncertain Publish Quarantine, Operator Recovery & Visibility Proof",
    personaName: "Nile Valley Crafts",
    personaContext: "Artisan homeware exporter · Jinja & Kampala",
    syntheticMarker: true,
    outcomeSummary:
      "Prevented duplicate post after timeout, raised exception alert, and verified live permalink.",
    steps: [
      {
        stepNumber: 1,
        title: "Execution budget timeout guard",
        actor: "System Guard",
        moduleLabel: "Publishing Dispatch",
        summary: "Upstream Graph API stalls at 47.2s after payload receipt; execution budget halts retry.",
        status: "attention_raised",
        inputPreview: {
          routeBudgetMs: 48_000,
          elapsedMs: 47_210,
          preSubmitCompleted: true,
        },
        outputPreview: {
          targetStatus: "needs_review",
          autoRetrySuppressed: true,
        },
      },
      {
        stepNumber: 2,
        title: "Surface in Exception Triage",
        actor: "System Guard",
        moduleLabel: "Dashboard & Watchdog",
        summary: "Operational event logs once per 24h and surfaces at top of Overview.",
        status: "attention_raised",
        inputPreview: {
          eventType: "publish_needs_review",
          dedupeWindowHours: 24,
        },
        outputPreview: {
          exceptionQueueVisible: true,
          quarantinedFromWatchdogReset: true,
        },
      },
      {
        stepNumber: 3,
        title: "Confirm live post URL",
        actor: "Operator",
        moduleLabel: "Publishing Recovery",
        summary: "Operator checks Instagram profile and submits verified post URL.",
        status: "passed",
        inputPreview: {
          manualAction: "mark_published",
          submittedUrl: "https://www.instagram.com/p/Cdemo9182x/",
        },
        outputPreview: {
          urlHostValid: true,
          resolutionStatus: "published",
        },
      },
      {
        stepNumber: 4,
        title: "Reconcile parent & visibility proof",
        actor: "System Guard",
        moduleLabel: "Visibility Check",
        summary: "Parent content item reconciles to published and clears exception queue.",
        status: "resolved",
        inputPreview: {
          rpc: "resolve_uncertain_publishing_target",
          manuallyVerified: true,
        },
        outputPreview: {
          aggregateStatus: "published",
          openExceptionsRemaining: 0,
        },
      },
    ],
  };
}

function buildWorkflow3(): SyntheticPilotWorkflow {
  const readiness = buildSyntheticReadinessLookup();
  const mcpReadiness = readiness.get("mcp");
  const waReadiness = readiness.get("whatsapp_business");

  return {
    id: "mcp-ai-crm-followup",
    code: "PILOT-03",
    title: "Scoped MCP AI Draft Creation & CRM Follow-Up Closure",
    personaName: "Savanna Solar Advisory",
    personaContext: "Commercial solar installer · B2B sales & WhatsApp CRM",
    syntheticMarker: true,
    outcomeSummary:
      "Demonstrated draft-only AI guardrail via MCP alongside due CRM follow-up resolution.",
    steps: [
      {
        stepNumber: 1,
        title: "Authenticate scoped MCP client",
        actor: "External AI (MCP)",
        moduleLabel: "AI Agents / MCP",
        summary: "OAuth 2.1 token scopes assistant to workspace drafts with auto-publish off.",
        status: "passed",
        inputPreview: {
          connector: mcpReadiness?.name ?? "External AI / MCP",
          readiness: mcpReadiness?.classification ?? "verified_operational",
        },
        outputPreview: {
          autoPublishAllowed: false,
          workspaceIsolated: true,
        },
      },
      {
        stepNumber: 2,
        title: "Create bounded campaign draft",
        actor: "External AI (MCP)",
        moduleLabel: "Content Studio",
        summary: "Draft lands within 32 KB schema guard for human approval before queuing.",
        status: "passed",
        inputPreview: {
          tool: "create_content_draft",
          payloadBytes: 1_920,
        },
        outputPreview: {
          savedStatus: "draft",
          humanReviewRequired: true,
        },
      },
      {
        stepNumber: 3,
        title: "Log WhatsApp lead & due follow-up",
        actor: "Operator",
        moduleLabel: "CRM & WhatsApp",
        summary: "Capture commercial inquiry and schedule same-day callback task.",
        status: "attention_raised",
        inputPreview: {
          whatsappStatus: waReadiness?.classification ?? "pilot_gated",
          leadStage: "qualified",
        },
        outputPreview: {
          followupStatus: "open",
          dueOn: "2026-11-29",
        },
      },
      {
        stepNumber: 4,
        title: "Complete follow-up & approve draft",
        actor: "Operator",
        moduleLabel: "Dashboard Triage",
        summary: "Follow-up closes from Dashboard queue and draft proceeds to manual review.",
        status: "resolved",
        inputPreview: {
          followupAction: "mark_done",
          draftApproved: true,
        },
        outputPreview: {
          openFollowupsRemaining: 0,
          auditTrailComplete: true,
        },
      },
    ],
  };
}

export function getSyntheticPilotWorkflows(): SyntheticPilotWorkflow[] {
  return [buildWorkflow1(), buildWorkflow2(), buildWorkflow3()];
}

export function getSyntheticPilotWorkflowById(id: string): SyntheticPilotWorkflow | null {
  return getSyntheticPilotWorkflows().find((w) => w.id === id) ?? null;
}

export function simulateStepProgression(workflow: SyntheticPilotWorkflow, maxStep: number): {
  activeStep: SyntheticStepSnapshot;
  completedCount: number;
  isComplete: boolean;
} {
  const clamped = Math.max(1, Math.min(workflow.steps.length, Math.floor(maxStep)));
  return {
    activeStep: workflow.steps[clamped - 1],
    completedCount: clamped,
    isComplete: clamped === workflow.steps.length,
  };
}
