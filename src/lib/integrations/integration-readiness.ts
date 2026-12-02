import "server-only";

import { adobeExpressConfig } from "./adobe-express-config";
import { canvaConfig } from "./canva-config";
import { drivePickerConfig } from "./drive-picker-config";
import { dropboxPickerConfig } from "./dropbox-picker-config";
import { oneDrivePickerConfig } from "./onedrive-config";
import { loadProviderCapabilityMap } from "@/lib/social/provider-capabilities-server";
import {
  buildIntegrationReadinessMatrix,
  type IntegrationEnvSnapshot,
  type IntegrationReadinessItem,
} from "./integration-readiness-catalog";

function hasEnvPair(a: string | undefined, b: string | undefined): boolean {
  return Boolean(a?.trim() && b?.trim());
}

export function readIntegrationEnvSnapshot(workspaceId?: string): IntegrationEnvSnapshot {
  const encryptionReady = (process.env.SOCIAL_TOKEN_ENCRYPTION_KEY?.trim().length ?? 0) >= 32;
  const canvaPilot = canvaConfig(workspaceId);
  const adobePilot = adobeExpressConfig(workspaceId);
  const drivePilot = drivePickerConfig(workspaceId);
  const dropboxPilot = dropboxPickerConfig(workspaceId);
  const oneDrivePilot = oneDrivePickerConfig(workspaceId);

  return {
    metaConfigured: hasEnvPair(process.env.META_CLIENT_ID, process.env.META_CLIENT_SECRET) && Boolean(process.env.META_BUSINESS_LOGIN_CONFIG_ID?.trim()),
    instagramDirectConfigured: hasEnvPair(process.env.META_INSTAGRAM_CLIENT_ID, process.env.META_INSTAGRAM_CLIENT_SECRET),
    linkedInConfigured: hasEnvPair(process.env.LINKEDIN_CLIENT_ID, process.env.LINKEDIN_CLIENT_SECRET),
    linkedInPagesEnabled: process.env.LINKEDIN_PAGE_CONNECTIONS_ENABLED === "true",
    linkedInAnalyticsEnabled: process.env.LINKEDIN_ENABLE_POST_ANALYTICS === "true",
    xConfigured: hasEnvPair(process.env.X_CLIENT_ID, process.env.X_CLIENT_SECRET),
    blueskyConfigured: Boolean(process.env.BLUESKY_OAUTH_PRIVATE_KEY?.trim()),
    threadsConfigured: hasEnvPair(process.env.THREADS_APP_ID, process.env.THREADS_APP_SECRET),
    tiktokConfigured: hasEnvPair(process.env.TIKTOK_CLIENT_KEY, process.env.TIKTOK_CLIENT_SECRET),
    youtubeConfigured: hasEnvPair(process.env.YOUTUBE_CLIENT_ID, process.env.YOUTUBE_CLIENT_SECRET),
    youtubePublishingEnabled: process.env.YOUTUBE_PUBLISHING_ENABLED === "true",
    pinterestConfigured: hasEnvPair(process.env.PINTEREST_APP_ID, process.env.PINTEREST_APP_SECRET),
    pinterestPublishingEnabled: process.env.PINTEREST_PUBLISHING_ENABLED === "true",
    googleBusinessConfigured: hasEnvPair(process.env.GOOGLE_BUSINESS_CLIENT_ID, process.env.GOOGLE_BUSINESS_CLIENT_SECRET),
    whatsappWebhookConfigured: hasEnvPair(process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN, process.env.META_WHATSAPP_APP_SECRET),
    whatsappSignupConfigured: hasEnvPair(process.env.META_WHATSAPP_APP_ID, process.env.META_WHATSAPP_SIGNUP_CONFIG_ID),
    whatsappSignupEnabled: process.env.WHATSAPP_EMBEDDED_SIGNUP_ENABLED === "true",
    whatsappReceiverEnabled: process.env.WHATSAPP_WEBHOOK_RECEIVER_ENABLED === "true",
    canvaWorkspacePilotReady: Boolean(canvaPilot),
    canvaCredentialsConfigured: Boolean(process.env.ARSTAR_CANVA_CLIENT_ID?.trim() && process.env.ARSTAR_CANVA_CLIENT_SECRET?.trim() && encryptionReady),
    adobeWorkspacePilotReady: Boolean(adobePilot),
    adobeCredentialsConfigured: Boolean(process.env.ARSTAR_ADOBE_EXPRESS_CLIENT_ID?.trim()),
    driveWorkspacePilotReady: Boolean(drivePilot),
    drivePersistentReady: Boolean(drivePilot?.persistent),
    oneDriveWorkspacePilotReady: Boolean(oneDrivePilot),
    oneDriveCredentialsConfigured: Boolean(process.env.ARSTAR_ONEDRIVE_CLIENT_ID?.trim() && process.env.ARSTAR_ONEDRIVE_CLIENT_SECRET?.trim() && encryptionReady),
    dropboxWorkspacePilotReady: Boolean(dropboxPilot),
    mcpOAuthConfigured: Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() && process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()),
  };
}

export async function loadIntegrationReadinessMatrix(options?: {
  workspaceId?: string;
  brandId?: string | null;
}): Promise<IntegrationReadinessItem[]> {
  const providerCapabilities = await loadProviderCapabilityMap();
  const env = readIntegrationEnvSnapshot(options?.workspaceId);
  return buildIntegrationReadinessMatrix({
    env,
    providerCapabilities,
    brandId: options?.brandId,
  });
}
