import type { ProviderCapability } from "@/lib/social/provider-capabilities";

export type IntegrationClassification =
  | "verified_operational"
  | "operational_with_prerequisites"
  | "pilot_gated"
  | "blocked_provider_prerequisite"
  | "unavailable";

export type IntegrationCategory = "social_publishing" | "messaging_crm" | "cloud_creative" | "external_ai";

export type IntegrationReadinessItem = {
  key: string;
  name: string;
  category: IntegrationCategory;
  classification: IntegrationClassification;
  classificationLabel: string;
  serverConfigured: boolean;
  publishingEnabled: boolean;
  analyticsEnabled: boolean;
  workspacePilotEnabled: boolean | null;
  externalBlocker: string | null;
  remediation: string;
  targetHref: string;
};

export type IntegrationEnvSnapshot = {
  metaConfigured: boolean;
  instagramDirectConfigured: boolean;
  linkedInConfigured: boolean;
  linkedInPagesEnabled: boolean;
  linkedInAnalyticsEnabled: boolean;
  xConfigured: boolean;
  blueskyConfigured: boolean;
  threadsConfigured: boolean;
  tiktokConfigured: boolean;
  youtubeConfigured: boolean;
  youtubePublishingEnabled: boolean;
  pinterestConfigured: boolean;
  pinterestPublishingEnabled: boolean;
  googleBusinessConfigured: boolean;
  whatsappWebhookConfigured: boolean;
  whatsappSignupConfigured: boolean;
  whatsappSignupEnabled: boolean;
  whatsappReceiverEnabled: boolean;
  canvaWorkspacePilotReady: boolean;
  canvaCredentialsConfigured: boolean;
  adobeWorkspacePilotReady: boolean;
  adobeCredentialsConfigured: boolean;
  driveWorkspacePilotReady: boolean;
  drivePersistentReady: boolean;
  oneDriveWorkspacePilotReady: boolean;
  oneDriveCredentialsConfigured: boolean;
  dropboxWorkspacePilotReady: boolean;
  mcpOAuthConfigured: boolean;
};

export const CLASSIFICATION_LABELS: Record<IntegrationClassification, string> = {
  verified_operational: "Verified operational",
  operational_with_prerequisites: "Operational with provider prerequisites",
  pilot_gated: "Private pilot / workspace-gated",
  blocked_provider_prerequisite: "Blocked by provider approval / billing / credentials",
  unavailable: "Unavailable / planned",
};

export function buildIntegrationReadinessMatrix(input: {
  env: IntegrationEnvSnapshot;
  providerCapabilities: Record<string, ProviderCapability>;
  brandId?: string | null;
}): IntegrationReadinessItem[] {
  const { env, providerCapabilities, brandId } = input;
  const socialHref = brandId ? `/dashboard/brands/${encodeURIComponent(brandId)}/social-accounts` : "/dashboard/social-accounts";
  const crmWhatsappHref = brandId ? `/dashboard/crm/whatsapp?brand=${encodeURIComponent(brandId)}` : "/dashboard/crm/whatsapp";
  const integrationsHref = brandId ? `/dashboard/integrations?brandId=${encodeURIComponent(brandId)}` : "/dashboard/integrations";

  const cap = (platform: string) => providerCapabilities[platform];

  const items: IntegrationReadinessItem[] = [
    {
      key: "facebook",
      name: "Facebook Pages",
      category: "social_publishing",
      classification: env.metaConfigured && cap("facebook")?.publishing ? "operational_with_prerequisites" : "blocked_provider_prerequisite",
      classificationLabel: env.metaConfigured && cap("facebook")?.publishing ? CLASSIFICATION_LABELS.operational_with_prerequisites : CLASSIFICATION_LABELS.blocked_provider_prerequisite,
      serverConfigured: env.metaConfigured,
      publishingEnabled: Boolean(env.metaConfigured && cap("facebook")?.publishing),
      analyticsEnabled: Boolean(env.metaConfigured && cap("facebook")?.analytics),
      workspacePilotEnabled: null,
      externalBlocker: env.metaConfigured
        ? "Requires customer Facebook Page role & approved Meta Business Login permissions; MP4 video pilot remains gated."
        : "META_CLIENT_ID / META_CLIENT_SECRET / META_BUSINESS_LOGIN_CONFIG_ID missing.",
      remediation: "Connect a Facebook Page via Meta Business Login and verify Page permissions.",
      targetHref: socialHref,
    },
    {
      key: "instagram",
      name: "Instagram Professional",
      category: "social_publishing",
      classification: env.metaConfigured && cap("instagram")?.publishing ? "operational_with_prerequisites" : "blocked_provider_prerequisite",
      classificationLabel: env.metaConfigured && cap("instagram")?.publishing ? CLASSIFICATION_LABELS.operational_with_prerequisites : CLASSIFICATION_LABELS.blocked_provider_prerequisite,
      serverConfigured: env.metaConfigured || env.instagramDirectConfigured,
      publishingEnabled: Boolean(env.metaConfigured && cap("instagram")?.publishing),
      analyticsEnabled: Boolean(env.metaConfigured && cap("instagram")?.analytics),
      workspacePilotEnabled: null,
      externalBlocker: "Requires Instagram Professional account + Meta app permissions; Reels video pilot gated until live certification.",
      remediation: "Connect an Instagram Professional account linked to a Facebook Page (JPEG image & carousel posts active).",
      targetHref: socialHref,
    },
    {
      key: "linkedin",
      name: "LinkedIn",
      category: "social_publishing",
      classification: env.linkedInConfigured && cap("linkedin")?.publishing ? "operational_with_prerequisites" : "blocked_provider_prerequisite",
      classificationLabel: env.linkedInConfigured && cap("linkedin")?.publishing ? CLASSIFICATION_LABELS.operational_with_prerequisites : CLASSIFICATION_LABELS.blocked_provider_prerequisite,
      serverConfigured: env.linkedInConfigured,
      publishingEnabled: Boolean(env.linkedInConfigured && cap("linkedin")?.publishing),
      analyticsEnabled: Boolean(env.linkedInConfigured && cap("linkedin")?.analytics && env.linkedInAnalyticsEnabled),
      workspacePilotEnabled: null,
      externalBlocker: env.linkedInPagesEnabled
        ? "Organization Pages enabled; verify LinkedIn app permissions for personal vs organization scope."
        : "Personal publishing active; LinkedIn Company Pages & post analytics remain env-gated pending provider scope review.",
      remediation: "Connect personal LinkedIn profile; enable LINKEDIN_PAGE_CONNECTIONS_ENABLED only after app approval.",
      targetHref: socialHref,
    },
    {
      key: "bluesky",
      name: "Bluesky",
      category: "social_publishing",
      classification: env.blueskyConfigured && cap("bluesky")?.publishing ? "operational_with_prerequisites" : "blocked_provider_prerequisite",
      classificationLabel: env.blueskyConfigured && cap("bluesky")?.publishing ? CLASSIFICATION_LABELS.operational_with_prerequisites : CLASSIFICATION_LABELS.blocked_provider_prerequisite,
      serverConfigured: env.blueskyConfigured,
      publishingEnabled: Boolean(env.blueskyConfigured && cap("bluesky")?.publishing),
      analyticsEnabled: Boolean(env.blueskyConfigured && cap("bluesky")?.analytics),
      workspacePilotEnabled: null,
      externalBlocker: env.blueskyConfigured
        ? "ATProto OAuth configured (text <= 300 graphemes, up to 4 images <= 2 MB); live test verification per user account required."
        : "BLUESKY_OAUTH_PRIVATE_KEY missing.",
      remediation: "Enter handle to complete ATProto OAuth and run live account health check.",
      targetHref: socialHref,
    },
    {
      key: "x",
      name: "X (Twitter)",
      category: "social_publishing",
      classification: "blocked_provider_prerequisite",
      classificationLabel: CLASSIFICATION_LABELS.blocked_provider_prerequisite,
      serverConfigured: env.xConfigured,
      publishingEnabled: false,
      analyticsEnabled: false,
      workspacePilotEnabled: null,
      externalBlocker: "X API returns HTTP 402 without paid X API tier credits; publishing intentionally paused in arstar_provider_capabilities.",
      remediation: "Founder billing decision required to fund paid X API tier before re-enabling publishing.",
      targetHref: socialHref,
    },
    {
      key: "threads",
      name: "Threads",
      category: "social_publishing",
      classification: "blocked_provider_prerequisite",
      classificationLabel: CLASSIFICATION_LABELS.blocked_provider_prerequisite,
      serverConfigured: env.threadsConfigured,
      publishingEnabled: false,
      analyticsEnabled: false,
      workspacePilotEnabled: null,
      externalBlocker: "Meta Threads app review for threads_content_publish is pending; live publishing disabled until approved.",
      remediation: "Complete Meta Threads App Review and enable live Threads capability once verified.",
      targetHref: socialHref,
    },
    {
      key: "tiktok",
      name: "TikTok",
      category: "social_publishing",
      classification: "blocked_provider_prerequisite",
      classificationLabel: CLASSIFICATION_LABELS.blocked_provider_prerequisite,
      serverConfigured: env.tiktokConfigured,
      publishingEnabled: false,
      analyticsEnabled: false,
      workspacePilotEnabled: null,
      externalBlocker: "TikTok developer verification and video.publish review pending.",
      remediation: "Complete TikTok developer review and supervised MP4 upload verification.",
      targetHref: socialHref,
    },
    {
      key: "youtube",
      name: "YouTube Shorts",
      category: "social_publishing",
      classification: env.youtubeConfigured ? "pilot_gated" : "blocked_provider_prerequisite",
      classificationLabel: env.youtubeConfigured ? CLASSIFICATION_LABELS.pilot_gated : CLASSIFICATION_LABELS.blocked_provider_prerequisite,
      serverConfigured: env.youtubeConfigured,
      publishingEnabled: Boolean(env.youtubeConfigured && env.youtubePublishingEnabled && cap("youtube")?.publishing),
      analyticsEnabled: Boolean(env.youtubeConfigured && cap("youtube")?.analytics),
      workspacePilotEnabled: null,
      externalBlocker: "YOUTUBE_PUBLISHING_ENABLED is false; Google OAuth verification & supervised private upload test pending.",
      remediation: "Channel analytics read-only setup available; complete Google API audit before enabling private uploads.",
      targetHref: socialHref,
    },
    {
      key: "pinterest",
      name: "Pinterest",
      category: "social_publishing",
      classification: "blocked_provider_prerequisite",
      classificationLabel: CLASSIFICATION_LABELS.blocked_provider_prerequisite,
      serverConfigured: env.pinterestConfigured,
      publishingEnabled: false,
      analyticsEnabled: false,
      workspacePilotEnabled: null,
      externalBlocker: "PINTEREST_APP_ID / PINTEREST_APP_SECRET unconfigured and PINTEREST_PUBLISHING_ENABLED disabled pending Pinterest API approval.",
      remediation: "Register Pinterest developer app, set server credentials, and certify Pin upload flow.",
      targetHref: socialHref,
    },
    {
      key: "google_business",
      name: "Google Business Profile",
      category: "social_publishing",
      classification: "blocked_provider_prerequisite",
      classificationLabel: CLASSIFICATION_LABELS.blocked_provider_prerequisite,
      serverConfigured: env.googleBusinessConfigured,
      publishingEnabled: false,
      analyticsEnabled: false,
      workspacePilotEnabled: null,
      externalBlocker: "GOOGLE_BUSINESS_CLIENT_ID / SECRET missing and Google Business Profile API approval pending.",
      remediation: "Obtain Google Business Profile API approval and configure OAuth credentials.",
      targetHref: socialHref,
    },
    {
      key: "whatsapp_business",
      name: "WhatsApp Business",
      category: "messaging_crm",
      classification: env.whatsappWebhookConfigured || env.whatsappSignupConfigured ? "pilot_gated" : "blocked_provider_prerequisite",
      classificationLabel: env.whatsappWebhookConfigured || env.whatsappSignupConfigured ? CLASSIFICATION_LABELS.pilot_gated : CLASSIFICATION_LABELS.blocked_provider_prerequisite,
      serverConfigured: env.whatsappWebhookConfigured && env.whatsappSignupConfigured,
      publishingEnabled: false,
      analyticsEnabled: false,
      workspacePilotEnabled: null,
      externalBlocker: env.whatsappSignupEnabled && env.whatsappReceiverEnabled
        ? "Customer messaging & CRM intake only (not social publishing); requires Meta Business verification & verified phone."
        : "WHATSAPP_EMBEDDED_SIGNUP_ENABLED / WHATSAPP_WEBHOOK_RECEIVER_ENABLED held off until Meta WABA webhook testing completes.",
      remediation: "Complete Meta Business portfolio & WABA webhook verification before enabling live embedded signup.",
      targetHref: crmWhatsappHref,
    },
    {
      key: "canva",
      name: "Canva",
      category: "cloud_creative",
      classification: env.canvaCredentialsConfigured ? "pilot_gated" : "blocked_provider_prerequisite",
      classificationLabel: env.canvaCredentialsConfigured ? CLASSIFICATION_LABELS.pilot_gated : CLASSIFICATION_LABELS.blocked_provider_prerequisite,
      serverConfigured: env.canvaCredentialsConfigured,
      publishingEnabled: false,
      analyticsEnabled: false,
      workspacePilotEnabled: env.canvaWorkspacePilotReady,
      externalBlocker: env.canvaWorkspacePilotReady
        ? "Enabled for current pilot workspace only; Canva public app review pending for general workspaces."
        : "Restricted to ARSTAR_CANVA_WORKSPACE_ID pilot allowlist.",
      remediation: "Allowlisted pilot workspaces can import design exports; non-pilot workspaces upload exports manually.",
      targetHref: integrationsHref,
    },
    {
      key: "adobe",
      name: "Adobe Express",
      category: "cloud_creative",
      classification: env.adobeCredentialsConfigured ? "pilot_gated" : "blocked_provider_prerequisite",
      classificationLabel: env.adobeCredentialsConfigured ? CLASSIFICATION_LABELS.pilot_gated : CLASSIFICATION_LABELS.blocked_provider_prerequisite,
      serverConfigured: env.adobeCredentialsConfigured,
      publishingEnabled: false,
      analyticsEnabled: false,
      workspacePilotEnabled: env.adobeWorkspacePilotReady,
      externalBlocker: "Adobe Embed SDK v4 development evaluation only, restricted to founder workspace allowlist.",
      remediation: "Keep gated to pilot workspace until domain allowlisting and Adobe production review finish.",
      targetHref: integrationsHref,
    },
    {
      key: "drive",
      name: "Google Drive",
      category: "cloud_creative",
      classification: env.drivePersistentReady || env.driveWorkspacePilotReady ? "pilot_gated" : "blocked_provider_prerequisite",
      classificationLabel: env.drivePersistentReady || env.driveWorkspacePilotReady ? CLASSIFICATION_LABELS.pilot_gated : CLASSIFICATION_LABELS.blocked_provider_prerequisite,
      serverConfigured: env.drivePersistentReady,
      publishingEnabled: false,
      analyticsEnabled: false,
      workspacePilotEnabled: env.driveWorkspacePilotReady,
      externalBlocker: env.driveWorkspacePilotReady
        ? "Selected-file picker active for allowlisted pilot workspace; general rollout awaits Google OAuth verification."
        : "Restricted to ARSTAR_DRIVE_PICKER_WORKSPACE_ID pilot allowlist.",
      remediation: "Use manual media upload in non-pilot workspaces until Google OAuth verification completes.",
      targetHref: integrationsHref,
    },
    {
      key: "onedrive",
      name: "OneDrive",
      category: "cloud_creative",
      classification: env.oneDriveCredentialsConfigured ? "pilot_gated" : "blocked_provider_prerequisite",
      classificationLabel: env.oneDriveCredentialsConfigured ? CLASSIFICATION_LABELS.pilot_gated : CLASSIFICATION_LABELS.blocked_provider_prerequisite,
      serverConfigured: env.oneDriveCredentialsConfigured,
      publishingEnabled: false,
      analyticsEnabled: false,
      workspacePilotEnabled: env.oneDriveWorkspacePilotReady,
      externalBlocker: env.oneDriveCredentialsConfigured
        ? "Read-only Files.Read browser scoped to pilot workspace."
        : "ARSTAR_ONEDRIVE_PILOT / Microsoft Entra client credentials not active for this workspace.",
      remediation: "Configure Microsoft Entra app credentials and workspace pilot ID before enabling OneDrive browser.",
      targetHref: integrationsHref,
    },
    {
      key: "dropbox",
      name: "Dropbox",
      category: "cloud_creative",
      classification: env.dropboxWorkspacePilotReady ? "pilot_gated" : "blocked_provider_prerequisite",
      classificationLabel: env.dropboxWorkspacePilotReady ? CLASSIFICATION_LABELS.pilot_gated : CLASSIFICATION_LABELS.blocked_provider_prerequisite,
      serverConfigured: env.dropboxWorkspacePilotReady,
      publishingEnabled: false,
      analyticsEnabled: false,
      workspacePilotEnabled: env.dropboxWorkspacePilotReady,
      externalBlocker: "Selected-file chooser scoped strictly to pilot workspace allowlist.",
      remediation: "Use manual upload in general workspaces until Dropbox production app review completes.",
      targetHref: integrationsHref,
    },
    {
      key: "mcp",
      name: "External AI / MCP (OAuth 2.1)",
      category: "external_ai",
      classification: env.mcpOAuthConfigured ? "verified_operational" : "blocked_provider_prerequisite",
      classificationLabel: env.mcpOAuthConfigured ? CLASSIFICATION_LABELS.verified_operational : CLASSIFICATION_LABELS.blocked_provider_prerequisite,
      serverConfigured: env.mcpOAuthConfigured,
      publishingEnabled: false,
      analyticsEnabled: false,
      workspacePilotEnabled: null,
      externalBlocker: "Auto-publishing by third-party AI apps remains disabled; knowledge writes enter pending human review.",
      remediation: "Connect via scoped OAuth 2.1 PKCE under Settings -> Developer connections.",
      targetHref: "/dashboard/agents",
    },
  ];

  return items;
}

export function summarizeIntegrationReadinessCounts(items: readonly IntegrationReadinessItem[]) {
  return {
    total: items.length,
    verifiedOperational: items.filter((i) => i.classification === "verified_operational").length,
    operationalWithPrerequisites: items.filter((i) => i.classification === "operational_with_prerequisites").length,
    pilotGated: items.filter((i) => i.classification === "pilot_gated").length,
    blocked: items.filter((i) => i.classification === "blocked_provider_prerequisite").length,
    unavailable: items.filter((i) => i.classification === "unavailable").length,
  };
}
