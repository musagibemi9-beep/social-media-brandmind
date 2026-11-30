import { describe, expect, it } from "vitest";
import { buildProviderCapabilityMap } from "@/lib/social/provider-capabilities";
import {
  buildIntegrationReadinessMatrix,
  summarizeIntegrationReadinessCounts,
  type IntegrationEnvSnapshot,
} from "./integration-readiness-catalog";

const PRODUCTION_LIKE_ENV: IntegrationEnvSnapshot = {
  metaConfigured: true,
  instagramDirectConfigured: true,
  linkedInConfigured: true,
  linkedInPagesEnabled: false,
  linkedInAnalyticsEnabled: false,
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
  canvaWorkspacePilotReady: false,
  canvaCredentialsConfigured: true,
  adobeWorkspacePilotReady: false,
  adobeCredentialsConfigured: true,
  driveWorkspacePilotReady: false,
  drivePersistentReady: false,
  oneDriveWorkspacePilotReady: false,
  oneDriveCredentialsConfigured: false,
  dropboxWorkspacePilotReady: false,
  mcpOAuthConfigured: true,
};

describe("integration readiness truthfulness matrix", () => {
  it("classifies all 17 platform and app connectors honestly without advertising blocked providers as live", () => {
    const matrix = buildIntegrationReadinessMatrix({
      env: PRODUCTION_LIKE_ENV,
      providerCapabilities: buildProviderCapabilityMap(),
      brandId: "brand-1",
    });

    expect(matrix).toHaveLength(17);

    const byKey = new Map(matrix.map((item) => [item.key, item]));
    expect(byKey.get("mcp")?.classification).toBe("verified_operational");
    expect(byKey.get("facebook")?.classification).toBe("operational_with_prerequisites");
    expect(byKey.get("instagram")?.classification).toBe("operational_with_prerequisites");
    expect(byKey.get("linkedin")?.classification).toBe("operational_with_prerequisites");
    expect(byKey.get("bluesky")?.classification).toBe("operational_with_prerequisites");

    // Blocked / paused / unreviewed social connectors must NEVER claim publishingEnabled = true
    expect(byKey.get("x")).toMatchObject({ classification: "blocked_provider_prerequisite", publishingEnabled: false });
    expect(byKey.get("threads")).toMatchObject({ classification: "blocked_provider_prerequisite", publishingEnabled: false });
    expect(byKey.get("tiktok")).toMatchObject({ classification: "blocked_provider_prerequisite", publishingEnabled: false });
    expect(byKey.get("pinterest")).toMatchObject({ classification: "blocked_provider_prerequisite", publishingEnabled: false });
    expect(byKey.get("google_business")).toMatchObject({ classification: "blocked_provider_prerequisite", publishingEnabled: false });
    expect(byKey.get("youtube")).toMatchObject({ classification: "pilot_gated", publishingEnabled: false, analyticsEnabled: true });

    const counts = summarizeIntegrationReadinessCounts(matrix);
    expect(counts.total).toBe(17);
    expect(counts.verifiedOperational).toBe(1);
    expect(counts.operationalWithPrerequisites).toBe(4);
    expect(counts.blocked).toBeGreaterThanOrEqual(5);
  });

  it("marks workspace-scoped creative/storage pilots available only when the workspace matches", () => {
    const matrix = buildIntegrationReadinessMatrix({
      env: {
        ...PRODUCTION_LIKE_ENV,
        canvaWorkspacePilotReady: true,
        driveWorkspacePilotReady: true,
        drivePersistentReady: true,
      },
      providerCapabilities: buildProviderCapabilityMap(),
    });
    const byKey = new Map(matrix.map((item) => [item.key, item]));
    expect(byKey.get("canva")?.workspacePilotEnabled).toBe(true);
    expect(byKey.get("drive")?.workspacePilotEnabled).toBe(true);
    expect(byKey.get("adobe")?.workspacePilotEnabled).toBe(false);
  });
});
