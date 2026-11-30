import { cloudGate, cloudGateMessages } from "@/lib/ai/cloud-gate";
import { runWorkersAI } from "@/lib/ai/cloudflare";
import { buildPhotoBrief, readFluxPhoto } from "@/app/dashboard/design-studio/photo-composition";
import { NextResponse } from "next/server";
import { checkSocialAccountProviderHealth } from "@/lib/social/social-account-health";
import { createAdminClient } from "@/lib/supabase/admin";
import { verifyAccessToken } from "@/lib/oauth/server";
import { allowLocalMcpDevelopmentToken } from "@/lib/oauth/dev-token-policy";
import { requiredToolScope, toolIsAuthorized } from "@/lib/oauth/permissions";
import { publicationAnnotations } from "@/lib/mcp/tool-annotations";
import { internalPublishingUrl } from "@/lib/oauth/publishing-delegation";
import { isAllowedMcpOrigin, mcpAuthChallengeHeader } from "@/lib/mcp/transport-security";
import { addMcpPlanIdeas, createMcpCampaignPlan, getMcpBrandContext, getMcpPlan, loadMcpWorkspaceScope } from "@/lib/mcp/ai-actions";
import { cancelMcpSchedule, connectMcpConnectionCandidates, deleteMcpContent, dismissMcpFailedPublishing, disconnectMcpSocialAccount, getMcpAnalyticsHealth, getMcpAttentionItems, getMcpCalendar, getMcpContent, getMcpOperationalAnalytics, getMcpPublishingStatus, getMcpSystemHealth, getMcpSocialConnectionLink, listMcpConnectionCandidates, rescheduleMcpTarget, retryMcpPublishing, scheduleMcpContent, syncMcpSocialPerformance, updateMcpContent } from "@/lib/mcp/product-actions";
import { addMcpBrandKnowledge, listMcpBrandAssets, listMcpBrandKnowledge, listMcpWorkspaceMembers, reviewMcpBrandKnowledge, updateMcpBrandIdentity, updateMcpBrandProfile } from "@/lib/mcp/brand-actions";
import { saveOrReuseBrandMediaAsset } from "@/lib/media/asset-registry";
import { consumeWorkspaceAiAction } from "@/lib/billing/workspace-usage";
import { requireWorkspaceFeatureEntitlement } from "@/lib/billing/entitlements";
import { evaluateAssistantApprovalBoundary, recordAssistantRun } from "@/lib/ai/assistant-governance";
import { recordOperationalEvent, resolveOperationalEvent } from "@/lib/operations/monitoring";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PROTOCOL_VERSION = "2025-06-18";
const SERVER_NAME = "brandmind";
const SERVER_VERSION = "0.9.0";

type JsonRpcRequest = {
  jsonrpc?: string;
  id?: string | number | null;
  method?: string;
  params?: Record<string, unknown>;
};

function jsonRpc(id: JsonRpcRequest["id"], result: unknown) {
  return NextResponse.json({ jsonrpc: "2.0", id: id ?? null, result }, {
    headers: {
      "Cache-Control": "no-store",
      "Mcp-Protocol-Version": PROTOCOL_VERSION,
    },
  });
}

function errorRpc(id: JsonRpcRequest["id"], code: number, message: string, data?: unknown) {
  return NextResponse.json({
    jsonrpc: "2.0",
    id: id ?? null,
    error: { code, message, ...(data === undefined ? {} : { data }) },
  }, {
    status: 200,
    headers: {
      "Cache-Control": "no-store",
      "Mcp-Protocol-Version": PROTOCOL_VERSION,
    },
  });
}

const tools = [
  {
    name: "brandmind_profile",
    title: "Get BrandMind profile",
    description: "Return the BrandMind workspace identity available to the connected user. Use this first when you need to understand which BrandMind workspace is connected.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true, openWorldHint: false, destructiveHint: false },
    securitySchemes: [{ type: "oauth2", scopes: ["brandmind:read"] }],
  },
  {
    name: "brandmind_get_brand_context",
    title: "Get BrandMind brand intelligence",
    description: "Read approved brand profile, identity, voice, audience, knowledge and available 30-day performance summaries for one accessible active brand. Use these sources before recommending or drafting campaigns. Missing measurements are null; imported and provider snapshot values must not be added together.",
    inputSchema: {
      type: "object",
      required: ["brandId"],
      properties: { brandId: { type: "string", description: "BrandMind brand ID." } },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, openWorldHint: false, destructiveHint: false },
    securitySchemes: [{ type: "oauth2", scopes: ["brandmind:read"] }],
  },
  {
    name: "brandmind_update_brand_profile",
    title: "Update BrandMind brand profile",
    description: "Update a BrandMind brand's website, mission, vision, audience, positioning, tone, values, content pillars, and vocabulary rules.",
    inputSchema: {
      type: "object",
      required: ["brandId"],
      properties: {
        brandId: { type: "string" },
        websiteUrl: { type: ["string", "null"] },
        mission: { type: ["string", "null"] },
        vision: { type: ["string", "null"] },
        audience: { type: ["string", "null"] },
        positioning: { type: ["string", "null"] },
        toneOfVoice: { type: ["string", "null"] },
        values: { type: "array", items: { type: "string" } },
        contentPillars: { type: "array", items: { type: "string" } },
        preferredVocabulary: { type: "array", items: { type: "string" } },
        prohibitedVocabulary: { type: "array", items: { type: "string" } },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: false, openWorldHint: false, destructiveHint: false },
    securitySchemes: [{ type: "oauth2", scopes: ["brandmind:write"] }],
  },
  {
    name: "brandmind_update_brand_identity",
    title: "Update BrandMind visual identity",
    description: "Update a brand's logo URL, colors, fonts, visual style, imagery rules, and logo rules.",
    inputSchema: {
      type: "object",
      required: ["brandId"],
      properties: {
        brandId: { type: "string" },
        logoUrl: { type: ["string", "null"] },
        primaryColor: { type: ["string", "null"] },
        secondaryColor: { type: ["string", "null"] },
        accentColor: { type: ["string", "null"] },
        backgroundColor: { type: ["string", "null"] },
        textColor: { type: ["string", "null"] },
        headingFont: { type: ["string", "null"] },
        bodyFont: { type: ["string", "null"] },
        visualStyle: { type: ["string", "null"] },
        imageryRules: { type: ["string", "null"] },
        logoRules: { type: ["string", "null"] },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: false, openWorldHint: false, destructiveHint: false },
    securitySchemes: [{ type: "oauth2", scopes: ["brandmind:write"] }],
  },
  {
    name: "brandmind_list_brand_knowledge",
    title: "List BrandMind brand knowledge",
    description: "Read approved, pending, or rejected brand knowledge and research saved for a brand.",
    inputSchema: {
      type: "object",
      required: ["brandId"],
      properties: {
        brandId: { type: "string" },
        reviewStatus: { type: "string", enum: ["approved", "pending", "rejected"] },
        limit: { type: "integer", minimum: 1, maximum: 300, default: 100 },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, openWorldHint: false, destructiveHint: false },
    securitySchemes: [{ type: "oauth2", scopes: ["brandmind:read"] }],
  },
  {
    name: "brandmind_add_brand_knowledge",
    title: "Save BrandMind brand research",
    description: "Save research or knowledge into a BrandMind brand. AI-added knowledge is always stored as pending until explicitly approved.",
    inputSchema: {
      type: "object",
      required: ["brandId", "content"],
      properties: {
        brandId: { type: "string" },
        title: { type: "string" },
        knowledgeType: { type: "string" },
        content: { type: "string" },
        sourceUrl: { type: ["string", "null"] },
        sourceType: { type: "string", enum: ["manual", "website", "document", "asset", "research"] },
        metadata: { type: "object", additionalProperties: true },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: false, openWorldHint: true, destructiveHint: false },
    securitySchemes: [{ type: "oauth2", scopes: ["brandmind:write"] }],
  },
  {
    name: "brandmind_review_brand_knowledge",
    title: "Review BrandMind brand knowledge",
    description: "Approve, reject, or return a saved BrandMind knowledge item to pending. Approved knowledge becomes part of trusted brand context.",
    inputSchema: {
      type: "object",
      required: ["brandId", "knowledgeId", "reviewStatus"],
      properties: {
        brandId: { type: "string" },
        knowledgeId: { type: "string" },
        reviewStatus: { type: "string", enum: ["approved", "rejected", "pending"] },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: false, openWorldHint: false, destructiveHint: true },
    securitySchemes: [{ type: "oauth2", scopes: ["brandmind:write"] }],
  },
  {
    name: "brandmind_list_brand_assets",
    title: "List BrandMind brand assets",
    description: "List logos, images, videos, documents, templates, fonts, and other registered assets for one BrandMind brand.",
    inputSchema: {
      type: "object",
      required: ["brandId"],
      properties: {
        brandId: { type: "string" },
        limit: { type: "integer", minimum: 1, maximum: 300, default: 100 },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, openWorldHint: false, destructiveHint: false },
    securitySchemes: [{ type: "oauth2", scopes: ["brandmind:read"] }],
  },
  {
    name: "brandmind_list_workspace_members",
    title: "List BrandMind workspace members",
    description: "Read the members and roles in a BrandMind workspace accessible to the connected user.",
    inputSchema: {
      type: "object",
      required: ["workspaceId"],
      properties: { workspaceId: { type: "string" } },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, openWorldHint: false, destructiveHint: false },
    securitySchemes: [{ type: "oauth2", scopes: ["brandmind:read"] }],
  },
  {
    name: "brandmind_get_plan",
    title: "Read BrandMind Plan Studio",
    description: "Read saved Plan Studio boards and cards for the workspace containing a selected brand. Use this to understand existing ideas, campaigns, plans, dates, and relationships before adding new planning work.",
    inputSchema: {
      type: "object",
      required: ["brandId"],
      properties: {
        brandId: { type: "string" },
        boardId: { type: "string", description: "Optional Plan Studio board ID." },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, openWorldHint: false, destructiveHint: false },
    securitySchemes: [{ type: "oauth2", scopes: ["brandmind:read"] }],
  },
  {
    name: "brandmind_add_plan_ideas",
    title: "Add ideas to BrandMind Plan Studio",
    description: "Save one or more structured ideas into a BrandMind planning board. This does not schedule or publish anything.",
    inputSchema: {
      type: "object",
      required: ["brandId", "ideas"],
      properties: {
        brandId: { type: "string" },
        boardId: { type: "string" },
        boardName: { type: "string" },
        ideas: {
          type: "array",
          minItems: 1,
          maxItems: 50,
          items: {
            type: "object",
            required: ["title"],
            properties: {
              title: { type: "string" },
              body: { type: "string" },
              category: { type: "string" },
              platform: { type: "string" },
              priority: { type: "string" },
              date: { type: "string" },
              tags: { type: "array", items: { type: "string" } },
            },
            additionalProperties: false,
          },
        },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: false, openWorldHint: false, destructiveHint: false },
    securitySchemes: [{ type: "oauth2", scopes: ["brandmind:write"] }],
  },
  {
    name: "brandmind_create_campaign_plan",
    title: "Create a BrandMind campaign plan",
    description: "Create a new campaign board in Plan Studio with a campaign root card and optional connected idea cards. This saves planning work only; it does not publish or schedule posts.",
    inputSchema: {
      type: "object",
      required: ["brandId", "campaignName"],
      properties: {
        brandId: { type: "string" },
        campaignName: { type: "string" },
        objective: { type: "string" },
        audience: { type: "string" },
        startDate: { type: "string" },
        endDate: { type: "string" },
        ideas: {
          type: "array",
          maxItems: 40,
          items: {
            type: "object",
            required: ["title"],
            properties: {
              title: { type: "string" },
              body: { type: "string" },
              platform: { type: "string" },
              date: { type: "string" },
            },
            additionalProperties: false,
          },
        },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: false, openWorldHint: false, destructiveHint: false },
    securitySchemes: [{ type: "oauth2", scopes: ["brandmind:write"] }],
  },
  {
    name: "brandmind_list_accounts",
    title: "List connected social accounts",
    description: "List connected publishing destinations in the user's BrandMind workspace. Use this before publishing so the user can choose the correct platform/account.",
    inputSchema: {
      type: "object",
      properties: { brandId: { type: "string", description: "Optional BrandMind brand ID." } },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, openWorldHint: false, destructiveHint: false },
  },
  {
    name: "brandmind_list_content",
    title: "List BrandMind content",
    description: "Find drafts, scheduled posts, published posts, failed posts, or recent content in the user's BrandMind workspace.",
    inputSchema: {
      type: "object",
      properties: {
        status: { type: "string", enum: ["draft", "scheduled", "published", "failed"] },
        limit: { type: "integer", minimum: 1, maximum: 50, default: 20 },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, openWorldHint: false, destructiveHint: false },
  },
  {
    name: "brandmind_get_content",
    title: "Get BrandMind content item",
    description: "Load one BrandMind content item together with its publishing destinations and status. Use before editing, scheduling, canceling, or diagnosing a post.",
    inputSchema: {
      type: "object",
      required: ["contentId"],
      properties: { contentId: { type: "string" } },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, openWorldHint: false, destructiveHint: false },
    securitySchemes: [{ type: "oauth2", scopes: ["brandmind:read"] }],
  },
  {
    name: "brandmind_update_content",
    title: "Update BrandMind content",
    description: "Edit an existing BrandMind draft or approved content item. This does not publish it.",
    inputSchema: {
      type: "object",
      required: ["contentId"],
      properties: {
        contentId: { type: "string" },
        title: { type: "string" },
        caption: { type: "string" },
        hashtags: { type: "array", items: { type: "string" } },
        objective: { type: ["string", "null"] },
        platform: { type: "string" },
        format: { type: "string" },
        sourceUrl: { type: ["string", "null"] },
        mediaUrls: { type: "array", items: { type: "string", format: "uri" } },
        status: { type: "string", enum: ["draft", "approved", "archived"] },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: false, openWorldHint: false, destructiveHint: false },
    securitySchemes: [{ type: "oauth2", scopes: ["brandmind:write"] }],
  },
  {
    name: "brandmind_delete_content",
    title: "Delete BrandMind content",
    description: "Delete a BrandMind content item and its BrandMind publishing targets. This cannot remove copies already published on external social networks.",
    inputSchema: {
      type: "object",
      required: ["contentId"],
      properties: { contentId: { type: "string" } },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: false, openWorldHint: false, destructiveHint: true },
    securitySchemes: [{ type: "oauth2", scopes: ["brandmind:write"] }],
  },
  {
    name: "brandmind_get_calendar",
    title: "Read BrandMind calendar",
    description: "Read scheduled and historical publishing destinations from BrandMind's content calendar, optionally limited to a brand and time window.",
    inputSchema: {
      type: "object",
      properties: {
        brandId: { type: "string" },
        start: { type: "string", description: "Optional ISO date-time lower bound." },
        end: { type: "string", description: "Optional ISO date-time upper bound." },
        limit: { type: "integer", minimum: 1, maximum: 500, default: 200 },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, openWorldHint: false, destructiveHint: false },
    securitySchemes: [{ type: "oauth2", scopes: ["brandmind:read"] }],
  },
  {
    name: "brandmind_schedule_post",
    title: "Schedule BrandMind post",
    description: "Schedule an existing BrandMind content item to one or more connected social accounts at a future time.",
    inputSchema: {
      type: "object",
      required: ["contentId", "socialAccountIds", "scheduledAt"],
      properties: {
        contentId: { type: "string" },
        socialAccountIds: { type: "array", minItems: 1, items: { type: "string" } },
        scheduledAt: { type: "string", description: "Future ISO date-time." },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: false, openWorldHint: false, destructiveHint: true },
    securitySchemes: [{ type: "oauth2", scopes: ["brandmind:write"] }],
  },
  {
    name: "brandmind_reschedule_post",
    title: "Reschedule BrandMind destination",
    description: "Move one queued or failed publishing destination to a new future time.",
    inputSchema: {
      type: "object",
      required: ["targetId", "scheduledAt"],
      properties: {
        targetId: { type: "string" },
        scheduledAt: { type: "string", description: "Future ISO date-time." },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: false, openWorldHint: false, destructiveHint: true },
    securitySchemes: [{ type: "oauth2", scopes: ["brandmind:write"] }],
  },
  {
    name: "brandmind_cancel_schedule",
    title: "Cancel BrandMind scheduled destination",
    description: "Cancel one BrandMind publishing destination that has not already published or entered publishing.",
    inputSchema: {
      type: "object",
      required: ["targetId"],
      properties: { targetId: { type: "string" } },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: false, openWorldHint: false, destructiveHint: true },
    securitySchemes: [{ type: "oauth2", scopes: ["brandmind:write"] }],
  },
  {
    name: "brandmind_get_publishing_status",
    title: "Get BrandMind publishing status",
    description: "Inspect queued, publishing, published, failed, or canceled destinations and their publishing attempts.",
    inputSchema: {
      type: "object",
      properties: {
        contentId: { type: "string" },
        targetId: { type: "string" },
        status: { type: "string", enum: ["queued", "publishing", "published", "failed", "canceled"] },
        limit: { type: "integer", minimum: 1, maximum: 300, default: 100 },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, openWorldHint: false, destructiveHint: false },
    securitySchemes: [{ type: "oauth2", scopes: ["brandmind:read"] }],
  },
  {
    name: "brandmind_dismiss_failed_publish",
    title: "Dismiss failed publishing destination",
    description: "Cancel one failed publishing destination without publishing it. Use when the user wants to clear or abandon a stale failed destination. This does not delete the content item and does not publish anything.",
    inputSchema: {
      type: "object",
      required: ["targetId"],
      properties: { targetId: { type: "string" } },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: false, openWorldHint: false, destructiveHint: true },
    securitySchemes: [{ type: "oauth2", scopes: ["brandmind:write"] }],
  },
  {
    name: "brandmind_retry_publish",
    title: "Retry failed BrandMind publishing",
    description: "Requeue one failed publishing destination for BrandMind's automatic publishing worker.",
    inputSchema: {
      type: "object",
      required: ["targetId"],
      properties: { targetId: { type: "string" } },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: false, openWorldHint: true, destructiveHint: true },
    securitySchemes: [{ type: "oauth2", scopes: ["brandmind:write"] }],
  },
  {
    name: "brandmind_get_analytics_health",
    title: "Check BrandMind analytics permission health",
    description: "Inspect each connected social account's analytics readiness, last successful performance sync, declared scopes, and the latest provider permission/error message. Use this when reach, impressions, views, or engagement data are missing.",
    inputSchema: {
      type: "object",
      properties: {
        brandId: { type: "string" },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, openWorldHint: false, destructiveHint: false },
    securitySchemes: [{ type: "oauth2", scopes: ["brandmind:read"] }],
  },
  {
    name: "brandmind_sync_social_performance",
    title: "Sync real social post performance",
    description: "Fetch fresh post performance from supported connected social providers and store normalized metrics in BrandMind. Supported now: Facebook, Instagram, X, and Bluesky. This does not publish or modify social posts.",
    inputSchema: {
      type: "object",
      properties: {
        brandId: { type: "string" },
        targetId: { type: "string" },
        socialAccountId: { type: "string" },
        limit: { type: "integer", minimum: 1, maximum: 100, default: 40 },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: false, openWorldHint: true, destructiveHint: false },
    securitySchemes: [{ type: "oauth2", scopes: ["brandmind:write"] }],
  },
  {
    name: "brandmind_get_system_health",
    title: "Get BrandMind system health",
    description: "Return workspace-scoped operational health: unresolved incidents, expired/error social accounts, failed publishing destinations, and pending learning backlog. Read-only.",
    inputSchema: {
      type: "object",
      properties: {
        brandId: { type: "string" },
        limit: { type: "integer", minimum: 1, maximum: 100, default: 50 },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, openWorldHint: false, destructiveHint: false },
    securitySchemes: [{ type: "oauth2", scopes: ["brandmind:manage"] }],
  },
  {
    name: "brandmind_get_analytics",
    title: "Get BrandMind operational analytics",
    description: "Return BrandMind operational analytics for content, publishing destinations, connected accounts, and learning events. This currently excludes provider reach, impressions, clicks, comments, and follower growth.",
    inputSchema: {
      type: "object",
      properties: {
        brandId: { type: "string" },
        days: { type: "integer", minimum: 1, maximum: 365, default: 30 },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, openWorldHint: false, destructiveHint: false },
    securitySchemes: [{ type: "oauth2", scopes: ["brandmind:read"] }],
  },
  {
    name: "brandmind_get_attention_items",
    title: "Get BrandMind items needing attention",
    description: "List failed or currently publishing destinations that may need review, retry, or troubleshooting.",
    inputSchema: {
      type: "object",
      properties: {
        brandId: { type: "string" },
        limit: { type: "integer", minimum: 1, maximum: 100, default: 50 },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, openWorldHint: false, destructiveHint: false },
    securitySchemes: [{ type: "oauth2", scopes: ["brandmind:read"] }],
  },
  {
    name: "brandmind_list_connection_candidates",
    title: "List pending social account candidates",
    description: "After a Meta OAuth flow, list Facebook Pages or Instagram accounts that are waiting for the user to choose which ones BrandMind should connect.",
    inputSchema: {
      type: "object",
      required: ["brandId"],
      properties: { brandId: { type: "string" } },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, openWorldHint: false, destructiveHint: false },
    securitySchemes: [{ type: "oauth2", scopes: ["brandmind:read"] }],
  },
  {
    name: "brandmind_connect_candidates",
    title: "Connect selected social account candidates",
    description: "Connect user-selected Facebook or Instagram account candidates created by a completed OAuth flow. Only use after the user has chosen the exact accounts to connect.",
    inputSchema: {
      type: "object",
      required: ["brandId", "candidateIds"],
      properties: {
        brandId: { type: "string" },
        candidateIds: { type: "array", minItems: 1, items: { type: "string" } },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: false, openWorldHint: true, destructiveHint: false },
    securitySchemes: [{ type: "oauth2", scopes: ["brandmind:write"] }],
  },
  {
    name: "brandmind_get_account_connection_link",
    title: "Connect social account to BrandMind",
    description: "Return a BrandMind OAuth connection URL for a social platform. The user must open the URL and personally complete the provider consent flow.",
    inputSchema: {
      type: "object",
      required: ["brandId", "provider"],
      properties: {
        brandId: { type: "string" },
        provider: { type: "string", enum: ["facebook", "instagram", "instagram-direct", "linkedin", "x", "tiktok", "bluesky"] },
        handle: { type: "string", description: "Required only for Bluesky." },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: false, openWorldHint: true, destructiveHint: false },
    securitySchemes: [{ type: "oauth2", scopes: ["brandmind:read"] }],
  },
  {
    name: "brandmind_disconnect_account",
    title: "Disconnect BrandMind social account",
    description: "Disconnect one social account from a BrandMind brand. This can stop future publishing to that destination and should only be used when the user clearly requests disconnection.",
    inputSchema: {
      type: "object",
      required: ["brandId", "socialAccountId"],
      properties: {
        brandId: { type: "string" },
        socialAccountId: { type: "string" },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: false, openWorldHint: true, destructiveHint: true },
    securitySchemes: [{ type: "oauth2", scopes: ["brandmind:write"] }],
  },
  {
    name: "brandmind_list_designs",
    title: "List BrandMind Design Studio projects",
    description: "List saved Design Studio projects for one authorized brand. Read-only; returns metadata without exposing project documents.",
    inputSchema: { type: "object", required: ["brandId"], properties: { brandId: { type: "string" } }, additionalProperties: false },
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    securitySchemes: [{ type: "oauth2", scopes: ["brandmind:read"] }],
  },
  {
    name: "brandmind_generate_design",
    title: "Generate a BrandMind creative image",
    description: "Generate one original photographic creative asset for an authorized brand using the approved Cloudflare AI pilot, then store it in BrandMind media. Does not create editable text/layout, schedule, or publish. Administrator approval, operator allowlist, free-plan verification and database quota reservation are mandatory. No paid fallback or automatic retry.",
    inputSchema: { type: "object", required: ["brandId","prompt","width","height"], properties: { brandId: { type: "string" }, prompt: { type: "string", minLength: 1, maxLength: 1200 }, width: { type: "integer", minimum: 64, maximum: 4096 }, height: { type: "integer", minimum: 64, maximum: 4096 } }, additionalProperties: false },
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: true },
    securitySchemes: [{ type: "oauth2", scopes: ["brandmind:drafts"] }],
  },
  {
    name: "brandmind_upload_media",
    title: "Upload BrandMind media",
    description: "Upload an image into BrandMind media storage and return a permanent public URL that can be attached to a draft or publication. Use only for media the user explicitly wants to send to BrandMind.",
    inputSchema: {
      type: "object",
      required: ["brandId", "filename", "mimeType", "dataBase64"],
      properties: {
        brandId: { type: "string" },
        filename: { type: "string" },
        mimeType: { type: "string", description: "Image MIME type such as image/png or image/jpeg." },
        dataBase64: { type: "string", description: "Base64-encoded image bytes." },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: false, openWorldHint: false, destructiveHint: false },
    securitySchemes: [{ type: "oauth2", scopes: ["brandmind:write"] }],
  },
  {
    name: "brandmind_check_account",
    title: "Check social account health",
    description: "Check a connected social account and report real provider authorization health needed for publishing. Expiring OAuth tokens may be refreshed as part of the diagnostic.",
    inputSchema: {
      type: "object",
      required: ["socialAccountId"],
      properties: { socialAccountId: { type: "string" } },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, openWorldHint: true, destructiveHint: false },
    securitySchemes: [{ type: "oauth2", scopes: ["brandmind:read"] }],
  },
  {
    name: "brandmind_create_draft",
    title: "Create a BrandMind draft",
    description: "Create an editable social post draft in BrandMind. Do not publish it. Use this when the user asks to prepare content for later review.",
    inputSchema: {
      type: "object",
      required: ["brandId", "title", "caption"],
      properties: {
        brandId: { type: "string" },
        title: { type: "string" },
        caption: { type: "string" },
        hashtags: { type: "array", items: { type: "string" } },
        mediaUrls: { type: "array", items: { type: "string", format: "uri" } },
        mediaBase64: { type: "string", description: "Optional base64-encoded image to store with the draft." },
        mediaFilename: { type: "string" },
        mediaMimeType: { type: "string" },
        objective: { type: "string" },
        sourceUrl: { type: "string", format: "uri" },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: false, openWorldHint: false, destructiveHint: false },
    securitySchemes: [{ type: "oauth2", scopes: ["brandmind:write"] }],
  },
  {
    name: "brandmind_publish_now",
    title: "Publish a BrandMind post",
    description: "Publish a saved post to authorized accounts. For a new post, provide a stable idempotencyKey UUID and reuse it on HTTP retries; this prevents accidental duplicate dispatch. Publishing is an external side effect and needs clear user approval.",
    inputSchema: {
      type: "object",
      required: ["brandId", "socialAccountIds", "title", "caption"],
      properties: {
        brandId: { type: "string" },
        socialAccountIds: { type: "array", items: { type: "string" }, minItems: 1 },
        title: { type: "string" },
        caption: { type: "string" },
        hashtags: { type: "array", items: { type: "string" } },
        mediaUrls: { type: "array", items: { type: "string", format: "uri" } },
        mediaBase64: { type: "string", description: "Optional base64-encoded image to upload automatically before publishing." },
        mediaFilename: { type: "string", description: "Filename for mediaBase64, such as post.png." },
        mediaMimeType: { type: "string", description: "MIME type for mediaBase64, such as image/png." },
        contentId: { type: "string" },
        idempotencyKey: { type: "string", description: "Stable UUID per Publish Now submission, required when contentId is absent; reuse unchanged when recovering from a timeout." },
        objective: { type: "string" },
        sourceUrl: { type: "string", format: "uri" },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: false, openWorldHint: false, destructiveHint: true },
    securitySchemes: [{ type: "oauth2", scopes: ["brandmind:write"] }],
  },
];

function authenticate(request: Request) {
  const header = request.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  const origin = new URL(request.url).origin;

  const oauth = token ? verifyAccessToken(token, origin) : null;
  if (oauth) return { ...oauth, delegatedAccessToken: token };

  const configured = process.env.BRANDMIND_MCP_DEV_TOKEN;
  if (allowLocalMcpDevelopmentToken(process.env) && configured && token === configured) {
    const userId = process.env.BRANDMIND_MCP_USER_ID;
    if (userId) return { userId, scopes: new Set(["brandmind:read", "brandmind:write"]), delegatedAccessToken: null };
  }

  return null;
}

async function workspaceSnapshot(userId: string) {
  return loadMcpWorkspaceScope(userId);
}

async function handleTool(name: string, args: Record<string, unknown>, userId: string, delegated?: { accessToken: string; resourceOrigin: string }) {
  const admin = createAdminClient();

  if (name === "brandmind_profile") {
    const workspaces = await workspaceSnapshot(userId);
    return { userId, workspaces };
  }

  const workspaces = await workspaceSnapshot(userId);
  const workspaceIds = workspaces.map((item) => item.id);
  const brands = workspaces.flatMap((item) => Array.isArray(item.brands) ? item.brands : []);
  const brandIds = brands.map((brand) => brand.id);
  if (!workspaceIds.length) throw new Error("No BrandMind workspace is available for this connection.");

  // Enforce workspace-level entitlement matrix for campaign & MCP automation actions while keeping core reads/analytics open.
  const targetBrandForCheck = typeof args.brandId === "string" ? args.brandId : "";
  const workspaceForBrand = workspaces.find((ws) =>
    Array.isArray(ws.brands) && ws.brands.some((b) => b.id === targetBrandForCheck),
  )?.id ?? workspaceIds[0];

  if (name === "brandmind_create_campaign_plan") {
    const ent = await requireWorkspaceFeatureEntitlement({
      workspaceId: workspaceForBrand,
      feature: "campaigns",
      customLabel: "Campaign creation",
    });
    if (!ent.allowed) throw new Error(ent.message);
  }

  if (name === "brandmind_get_brand_context") {
    const brandId = typeof args.brandId === "string" ? args.brandId : "";
    if (!brandId) throw new Error("brandId is required.");
    return getMcpBrandContext(userId, brandId);
  }

  if (name === "brandmind_update_brand_profile") {
    const brandId = typeof args.brandId === "string" ? args.brandId : "";
    if (!brandId) throw new Error("brandId is required.");
    return updateMcpBrandProfile(userId, {
      brandId,
      websiteUrl: args.websiteUrl === null ? null : typeof args.websiteUrl === "string" ? args.websiteUrl : undefined,
      mission: args.mission === null ? null : typeof args.mission === "string" ? args.mission : undefined,
      vision: args.vision === null ? null : typeof args.vision === "string" ? args.vision : undefined,
      audience: args.audience === null ? null : typeof args.audience === "string" ? args.audience : undefined,
      positioning: args.positioning === null ? null : typeof args.positioning === "string" ? args.positioning : undefined,
      toneOfVoice: args.toneOfVoice === null ? null : typeof args.toneOfVoice === "string" ? args.toneOfVoice : undefined,
      values: Array.isArray(args.values) ? args.values.filter((value): value is string => typeof value === "string") : undefined,
      contentPillars: Array.isArray(args.contentPillars) ? args.contentPillars.filter((value): value is string => typeof value === "string") : undefined,
      preferredVocabulary: Array.isArray(args.preferredVocabulary) ? args.preferredVocabulary.filter((value): value is string => typeof value === "string") : undefined,
      prohibitedVocabulary: Array.isArray(args.prohibitedVocabulary) ? args.prohibitedVocabulary.filter((value): value is string => typeof value === "string") : undefined,
    });
  }

  if (name === "brandmind_update_brand_identity") {
    const brandId = typeof args.brandId === "string" ? args.brandId : "";
    if (!brandId) throw new Error("brandId is required.");
    return updateMcpBrandIdentity(userId, {
      brandId,
      logoUrl: args.logoUrl === null ? null : typeof args.logoUrl === "string" ? args.logoUrl : undefined,
      primaryColor: args.primaryColor === null ? null : typeof args.primaryColor === "string" ? args.primaryColor : undefined,
      secondaryColor: args.secondaryColor === null ? null : typeof args.secondaryColor === "string" ? args.secondaryColor : undefined,
      accentColor: args.accentColor === null ? null : typeof args.accentColor === "string" ? args.accentColor : undefined,
      backgroundColor: args.backgroundColor === null ? null : typeof args.backgroundColor === "string" ? args.backgroundColor : undefined,
      textColor: args.textColor === null ? null : typeof args.textColor === "string" ? args.textColor : undefined,
      headingFont: args.headingFont === null ? null : typeof args.headingFont === "string" ? args.headingFont : undefined,
      bodyFont: args.bodyFont === null ? null : typeof args.bodyFont === "string" ? args.bodyFont : undefined,
      visualStyle: args.visualStyle === null ? null : typeof args.visualStyle === "string" ? args.visualStyle : undefined,
      imageryRules: args.imageryRules === null ? null : typeof args.imageryRules === "string" ? args.imageryRules : undefined,
      logoRules: args.logoRules === null ? null : typeof args.logoRules === "string" ? args.logoRules : undefined,
    });
  }

  if (name === "brandmind_list_brand_knowledge") {
    const brandId = typeof args.brandId === "string" ? args.brandId : "";
    if (!brandId) throw new Error("brandId is required.");
    return listMcpBrandKnowledge(userId, {
      brandId,
      reviewStatus: args.reviewStatus === "approved" || args.reviewStatus === "pending" || args.reviewStatus === "rejected" ? args.reviewStatus : undefined,
      limit: typeof args.limit === "number" ? args.limit : undefined,
    });
  }

  if (name === "brandmind_add_brand_knowledge") {
    const brandId = typeof args.brandId === "string" ? args.brandId : "";
    const content = typeof args.content === "string" ? args.content : "";
    if (!brandId || !content.trim()) throw new Error("brandId and content are required.");
    return addMcpBrandKnowledge(userId, {
      brandId,
      title: typeof args.title === "string" ? args.title : undefined,
      knowledgeType: typeof args.knowledgeType === "string" ? args.knowledgeType : undefined,
      content,
      sourceUrl: args.sourceUrl === null ? null : typeof args.sourceUrl === "string" ? args.sourceUrl : undefined,
      sourceType: args.sourceType === "manual" || args.sourceType === "website" || args.sourceType === "document" || args.sourceType === "asset" || args.sourceType === "research" ? args.sourceType : undefined,
      metadata: args.metadata && typeof args.metadata === "object" && !Array.isArray(args.metadata) ? args.metadata as Record<string, unknown> : undefined,
    });
  }

  if (name === "brandmind_review_brand_knowledge") {
    const brandId = typeof args.brandId === "string" ? args.brandId : "";
    const knowledgeId = typeof args.knowledgeId === "string" ? args.knowledgeId : "";
    const reviewStatus = args.reviewStatus === "approved" || args.reviewStatus === "rejected" || args.reviewStatus === "pending" ? args.reviewStatus : null;
    if (!brandId || !knowledgeId || !reviewStatus) throw new Error("brandId, knowledgeId and reviewStatus are required.");
    return reviewMcpBrandKnowledge(userId, { brandId, knowledgeId, reviewStatus });
  }

  if (name === "brandmind_list_brand_assets") {
    const brandId = typeof args.brandId === "string" ? args.brandId : "";
    if (!brandId) throw new Error("brandId is required.");
    return listMcpBrandAssets(userId, {
      brandId,
      limit: typeof args.limit === "number" ? args.limit : undefined,
    });
  }

  if (name === "brandmind_list_workspace_members") {
    const workspaceId = typeof args.workspaceId === "string" ? args.workspaceId : "";
    if (!workspaceId) throw new Error("workspaceId is required.");
    return listMcpWorkspaceMembers(userId, { workspaceId });
  }

  if (name === "brandmind_get_plan") {
    const brandId = typeof args.brandId === "string" ? args.brandId : "";
    if (!brandId) throw new Error("brandId is required.");
    return getMcpPlan(userId, {
      brandId,
      boardId: typeof args.boardId === "string" ? args.boardId : undefined,
    });
  }

  if (name === "brandmind_add_plan_ideas") {
    const brandId = typeof args.brandId === "string" ? args.brandId : "";
    const ideas = Array.isArray(args.ideas) ? args.ideas : [];
    if (!brandId) throw new Error("brandId is required.");
    return addMcpPlanIdeas(userId, {
      brandId,
      boardId: typeof args.boardId === "string" ? args.boardId : undefined,
      boardName: typeof args.boardName === "string" ? args.boardName : undefined,
      ideas: ideas as Array<{ title: string; body?: string; category?: string; platform?: string; priority?: string; date?: string; tags?: string[] }>,
    });
  }

  if (name === "brandmind_create_campaign_plan") {
    const brandId = typeof args.brandId === "string" ? args.brandId : "";
    if (!brandId) throw new Error("brandId is required.");
    return createMcpCampaignPlan(userId, {
      brandId,
      campaignName: typeof args.campaignName === "string" ? args.campaignName : "",
      objective: typeof args.objective === "string" ? args.objective : undefined,
      audience: typeof args.audience === "string" ? args.audience : undefined,
      startDate: typeof args.startDate === "string" ? args.startDate : undefined,
      endDate: typeof args.endDate === "string" ? args.endDate : undefined,
      ideas: Array.isArray(args.ideas)
        ? args.ideas as Array<{ title: string; body?: string; platform?: string; date?: string }>
        : undefined,
    });
  }

  if (name === "brandmind_list_accounts") {
    const requestedBrandId = typeof args.brandId === "string" ? args.brandId : null;
    const ids = requestedBrandId ? [requestedBrandId] : brandIds;
    if (requestedBrandId && !brandIds.includes(requestedBrandId)) throw new Error("Brand is not in the connected BrandMind workspace.");
    const { data, error } = await admin
      .from("social_accounts")
      .select("id,brand_id,platform,account_name,username,provider_account_id,status,metadata")
      .in("brand_id", ids)
      .order("created_at", { ascending: true });
    if (error) throw new Error(error.message);
    return { accounts: (data ?? []).filter((account) =>
      !(account.metadata && typeof account.metadata === "object" &&
        !Array.isArray(account.metadata) &&
        (account.metadata as Record<string, unknown>).brandmindArchived === true)
    ) };
  }

  if (name === "brandmind_list_content") {
    const status = typeof args.status === "string" ? args.status : null;
    const limit = Math.min(Math.max(Number(args.limit ?? 20), 1), 50);
    let query = admin
      .from("content_items")
      .select("id,brand_id,title,caption,hashtags,platform,format,status,scheduled_at,published_at,media_urls,source_url,updated_at")
      .in("brand_id", brandIds)
      .order("updated_at", { ascending: false })
      .limit(limit);
    if (status) query = query.eq("status", status);
    const { data, error } = await query;
    if (error) throw new Error(error.message);
    return { items: data ?? [] };
  }

  if (name === "brandmind_check_account") {
    const socialAccountId = typeof args.socialAccountId === "string" ? args.socialAccountId : "";
    if (!socialAccountId) throw new Error("socialAccountId is required.");
    const { data: account, error } = await admin
      .from("social_accounts")
      .select("id,brand_id,platform,provider_account_id,access_token_encrypted,refresh_token_encrypted,token_expires_at,refresh_token_expires_at,status,account_name,username,scopes,metadata")
      .eq("id", socialAccountId)
      .maybeSingle();
    if (error || !account) throw new Error("Social account not found.");
    if (!brandIds.includes(account.brand_id)) throw new Error("Social account is not in the connected BrandMind workspace.");
    return checkSocialAccountProviderHealth(account);
  }

  if (name === "brandmind_get_content") {
    const contentId = typeof args.contentId === "string" ? args.contentId : "";
    if (!contentId) throw new Error("contentId is required.");
    return getMcpContent(userId, { contentId });
  }

  if (name === "brandmind_update_content") {
    const contentId = typeof args.contentId === "string" ? args.contentId : "";
    if (!contentId) throw new Error("contentId is required.");
    return updateMcpContent(userId, {
      contentId,
      title: typeof args.title === "string" ? args.title : undefined,
      caption: typeof args.caption === "string" ? args.caption : undefined,
      hashtags: Array.isArray(args.hashtags) ? args.hashtags.filter((value): value is string => typeof value === "string") : undefined,
      objective: args.objective === null ? null : typeof args.objective === "string" ? args.objective : undefined,
      platform: typeof args.platform === "string" ? args.platform : undefined,
      format: typeof args.format === "string" ? args.format : undefined,
      sourceUrl: args.sourceUrl === null ? null : typeof args.sourceUrl === "string" ? args.sourceUrl : undefined,
      mediaUrls: Array.isArray(args.mediaUrls) ? args.mediaUrls.filter((value): value is string => typeof value === "string") : undefined,
      status: args.status === "draft" || args.status === "approved" || args.status === "archived" ? args.status : undefined,
    });
  }

  if (name === "brandmind_delete_content") {
    const contentId = typeof args.contentId === "string" ? args.contentId : "";
    if (!contentId) throw new Error("contentId is required.");
    return deleteMcpContent(userId, { contentId });
  }

  if (name === "brandmind_get_calendar") {
    return getMcpCalendar(userId, {
      brandId: typeof args.brandId === "string" ? args.brandId : undefined,
      start: typeof args.start === "string" ? args.start : undefined,
      end: typeof args.end === "string" ? args.end : undefined,
      limit: typeof args.limit === "number" ? args.limit : undefined,
    });
  }

  if (name === "brandmind_schedule_post") {
    const contentId = typeof args.contentId === "string" ? args.contentId : "";
    const scheduledAt = typeof args.scheduledAt === "string" ? args.scheduledAt : "";
    const socialAccountIds = Array.isArray(args.socialAccountIds)
      ? args.socialAccountIds.filter((value): value is string => typeof value === "string")
      : [];
    if (!contentId || !scheduledAt || !socialAccountIds.length) throw new Error("contentId, socialAccountIds and scheduledAt are required.");
    return scheduleMcpContent(userId, { contentId, socialAccountIds, scheduledAt });
  }

  if (name === "brandmind_reschedule_post") {
    const targetId = typeof args.targetId === "string" ? args.targetId : "";
    const scheduledAt = typeof args.scheduledAt === "string" ? args.scheduledAt : "";
    if (!targetId || !scheduledAt) throw new Error("targetId and scheduledAt are required.");
    return rescheduleMcpTarget(userId, { targetId, scheduledAt });
  }

  if (name === "brandmind_cancel_schedule") {
    const targetId = typeof args.targetId === "string" ? args.targetId : "";
    if (!targetId) throw new Error("targetId is required.");
    return cancelMcpSchedule(userId, { targetId });
  }

  if (name === "brandmind_get_publishing_status") {
    return getMcpPublishingStatus(userId, {
      contentId: typeof args.contentId === "string" ? args.contentId : undefined,
      targetId: typeof args.targetId === "string" ? args.targetId : undefined,
      status: typeof args.status === "string" ? args.status : undefined,
      limit: typeof args.limit === "number" ? args.limit : undefined,
    });
  }

  if (name === "brandmind_dismiss_failed_publish") {
    const targetId = typeof args.targetId === "string" ? args.targetId : "";
    if (!targetId) throw new Error("targetId is required.");
    return dismissMcpFailedPublishing(userId, { targetId });
  }

  if (name === "brandmind_retry_publish") {
    const targetId = typeof args.targetId === "string" ? args.targetId : "";
    if (!targetId) throw new Error("targetId is required.");
    return retryMcpPublishing(userId, { targetId });
  }

  if (name === "brandmind_get_analytics_health") {
    return getMcpAnalyticsHealth(userId, {
      brandId: typeof args.brandId === "string" ? args.brandId : undefined,
    });
  }

  if (name === "brandmind_sync_social_performance") {
    return syncMcpSocialPerformance(userId, {
      brandId: typeof args.brandId === "string" ? args.brandId : undefined,
      targetId: typeof args.targetId === "string" ? args.targetId : undefined,
      socialAccountId: typeof args.socialAccountId === "string" ? args.socialAccountId : undefined,
      limit: typeof args.limit === "number" ? args.limit : undefined,
    });
  }

  if (name === "brandmind_get_system_health") {
    return getMcpSystemHealth(userId, {
      brandId: typeof args.brandId === "string" ? args.brandId : undefined,
      limit: typeof args.limit === "number" ? args.limit : undefined,
    });
  }

  if (name === "brandmind_get_analytics") {
    return getMcpOperationalAnalytics(userId, {
      brandId: typeof args.brandId === "string" ? args.brandId : undefined,
      days: typeof args.days === "number" ? args.days : undefined,
    });
  }

  if (name === "brandmind_get_attention_items") {
    return getMcpAttentionItems(userId, {
      brandId: typeof args.brandId === "string" ? args.brandId : undefined,
      limit: typeof args.limit === "number" ? args.limit : undefined,
    });
  }

  if (name === "brandmind_list_connection_candidates") {
    const brandId = typeof args.brandId === "string" ? args.brandId : "";
    if (!brandId) throw new Error("brandId is required.");
    return listMcpConnectionCandidates(userId, { brandId });
  }

  if (name === "brandmind_connect_candidates") {
    const brandId = typeof args.brandId === "string" ? args.brandId : "";
    const candidateIds = Array.isArray(args.candidateIds)
      ? args.candidateIds.filter((value): value is string => typeof value === "string")
      : [];
    if (!brandId || !candidateIds.length) throw new Error("brandId and candidateIds are required.");
    return connectMcpConnectionCandidates(userId, { brandId, candidateIds });
  }

  if (name === "brandmind_get_account_connection_link") {
    const brandId = typeof args.brandId === "string" ? args.brandId : "";
    const provider = args.provider;
    if (!brandId || !["facebook", "instagram", "instagram-direct", "linkedin", "x", "tiktok", "bluesky"].includes(String(provider))) {
      throw new Error("brandId and a supported provider are required.");
    }
    return getMcpSocialConnectionLink(userId, {
      brandId,
      provider: provider as "facebook" | "instagram" | "instagram-direct" | "linkedin" | "x" | "tiktok" | "bluesky",
      handle: typeof args.handle === "string" ? args.handle : undefined,
    });
  }

  if (name === "brandmind_disconnect_account") {
    const brandId = typeof args.brandId === "string" ? args.brandId : "";
    const socialAccountId = typeof args.socialAccountId === "string" ? args.socialAccountId : "";
    if (!brandId || !socialAccountId) throw new Error("brandId and socialAccountId are required.");
    return disconnectMcpSocialAccount(userId, { brandId, socialAccountId });
  }

  if (name === "brandmind_upload_media") {
    const brandId = typeof args.brandId === "string" ? args.brandId : "";
    if (!brandIds.includes(brandId)) throw new Error("Brand is not in the connected BrandMind workspace.");

    const filename = typeof args.filename === "string" ? args.filename.trim() : "";
    const mimeType = typeof args.mimeType === "string" ? args.mimeType.trim().toLowerCase() : "";
    const dataBase64 = typeof args.dataBase64 === "string" ? args.dataBase64.trim() : "";

    if (!filename) throw new Error("filename is required.");
    if (!/^image\/(png|jpe?g|webp|gif)$/i.test(mimeType)) {
      throw new Error("Only PNG, JPEG, WebP, and GIF images are supported.");
    }
    if (!dataBase64) throw new Error("dataBase64 is required.");

    const normalizedBase64 = dataBase64.replace(/^data:[^;]+;base64,/, "");
    if (normalizedBase64.length > 8 * 1024 * 1024) {
      throw new Error("Image is too large. Maximum encoded payload is 8 MB.");
    }

    let bytes: Buffer;
    try {
      bytes = Buffer.from(normalizedBase64, "base64");
    } catch {
      throw new Error("Invalid base64 image data.");
    }
    if (!bytes.length) throw new Error("Image data is empty.");

    const safeName = filename.replace(/[^a-zA-Z0-9._-]+/g, "-").replace(/^-+|-+$/g, "") || "image";
    const extension = safeName.includes(".") ? safeName.slice(safeName.lastIndexOf(".")) : (mimeType === "image/jpeg" ? ".jpg" : mimeType === "image/webp" ? ".webp" : mimeType === "image/gif" ? ".gif" : ".png");
    const baseName = safeName.replace(/\.[^.]+$/, "");
    const resolvedName = baseName + extension;

    const { data: brandRow } = await admin
      .from("brands")
      .select("workspace_id,status")
      .eq("id", brandId)
      .maybeSingle();
    if (!brandRow || brandRow.status === "archived") {
      throw new Error("Brand is archived or unavailable.");
    }

    const bucket = "brandmind-media";
    const { data: buckets, error: listBucketsError } = await admin.storage.listBuckets();
    if (listBucketsError) throw new Error("Unable to check media storage: " + listBucketsError.message);
    if (!buckets?.some((entry) => entry.name === bucket)) {
      const { error: bucketError } = await admin.storage.createBucket(bucket, { public: true, fileSizeLimit: "25MB" });
      if (bucketError && !/already exists|duplicate/i.test(bucketError.message)) {
        throw new Error("Unable to initialize media storage: " + bucketError.message);
      }
    }

    const saved = await saveOrReuseBrandMediaAsset({
      admin,
      brandId,
      userId,
      filename: resolvedName,
      mimeType,
      bytes: new Uint8Array(bytes),
      source: "mcp",
      workspaceId: brandRow.workspace_id,
    });
    return {
      media: {
        url: saved.url,
        filename: safeName,
        mimeType,
        sizeBytes: bytes.length,
        bucket,
        path: saved.path,
        deduplicated: saved.deduplicated,
        assetId: saved.assetId,
      },
    };
  }

  if (name === "brandmind_create_draft") {
    const brandId = typeof args.brandId === "string" ? args.brandId : "";
    if (!brandIds.includes(brandId)) throw new Error("Brand is not in the connected BrandMind workspace.");
    const title = typeof args.title === "string" ? args.title.trim() : "";
    const caption = typeof args.caption === "string" ? args.caption.trim() : "";
    if (!title || !caption) throw new Error("title and caption are required.");

    let mediaUrls = Array.isArray(args.mediaUrls) ? args.mediaUrls.filter((v): v is string => typeof v === "string") : [];
    const mediaBase64 = typeof args.mediaBase64 === "string" ? args.mediaBase64.trim() : "";
    if (mediaBase64) {
      const uploaded = await handleTool("brandmind_upload_media", {
        brandId,
        filename: typeof args.mediaFilename === "string" && args.mediaFilename.trim() ? args.mediaFilename.trim() : "brandmind-draft.png",
        mimeType: typeof args.mediaMimeType === "string" && args.mediaMimeType.trim() ? args.mediaMimeType.trim() : "image/png",
        dataBase64: mediaBase64,
      }, userId) as { media?: { url?: string } };
      const uploadedUrl = uploaded.media?.url;
      if (!uploadedUrl) throw new Error("Media upload completed without a public URL.");
      mediaUrls = [uploadedUrl, ...mediaUrls.filter((url) => url !== uploadedUrl)];
    }

    const { data, error } = await admin.from("content_items").insert({
      brand_id: brandId,
      created_by: userId,
      title,
      caption,
      hashtags: Array.isArray(args.hashtags) ? args.hashtags.filter((v): v is string => typeof v === "string") : [],
      platform: "multi-platform",
      format: "social-post",
      objective: typeof args.objective === "string" ? args.objective : null,
      source_url: typeof args.sourceUrl === "string" ? args.sourceUrl : null,
      media_urls: mediaUrls,
      status: "draft",
    }).select("id,brand_id,title,caption,hashtags,status,media_urls,source_url,created_at,updated_at").single();
    if (error || !data) throw new Error(error?.message ?? "Unable to create draft.");
    return { item: data };
  }

  if (name === "brandmind_list_designs") {
    const brandId = typeof args.brandId === "string" ? args.brandId : "";
    if (!brandIds.includes(brandId)) throw new Error("Brand is not in the connected BrandMind workspace.");
    const { data, error } = await admin.from("design_studio_projects")
      .select("id,name,updated_at,revision").eq("brand_id", brandId).eq("owner_id", userId)
      .order("updated_at", { ascending: false }).limit(50);
    if (error) throw new Error("Unable to list Design Studio projects.");
    return { designs: data ?? [] };
  }

  if (name === "brandmind_generate_design") {
    const brandId = typeof args.brandId === "string" ? args.brandId : "";
    if (!brandIds.includes(brandId)) throw new Error("Brand is not in the connected BrandMind workspace.");
    const prompt = typeof args.prompt === "string" ? args.prompt.trim() : "";
    const width = args.width, height = args.height;
    if (!prompt || prompt.length > 1200 || !Number.isInteger(width) || !Number.isInteger(height) ||
      Number(width) < 64 || Number(height) < 64 || Number(width) > 4096 || Number(height) > 4096) {
      throw new Error("Provide a brief (1–1200 characters) and canvas dimensions (64–4096 pixels).");
    }
    const gate = cloudGate(process.env, userId);
    if (gate !== "CLOUD_READY") throw new Error(cloudGateMessages[gate]);
    const { data: brand, error: brandError } = await admin.from("brands").select("name,workspace_id").eq("id", brandId).single();
    if (brandError || !brand) throw new Error("Brand unavailable.");
    const aiQuota = await consumeWorkspaceAiAction(brand.workspace_id, 1);
    if (!aiQuota.ok && aiQuota.reason === "limit_reached") {
      throw new Error(aiQuota.message);
    }
    const { data: identity } = await admin.from("brand_identities").select("primary_color,secondary_color,accent_color").eq("brand_id",brandId).maybeSingle();
    const palette = [identity?.primary_color,identity?.secondary_color,identity?.accent_color]
      .filter((v): v is string => typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v));
    const brief = buildPhotoBrief(prompt,brand.name,palette,Number(width),Number(height));
    const { data: reserved, error: quotaError } = await admin.rpc("reserve_brandmind_cloud_ai",{p_user:userId,p_kind:"image"});
    if (quotaError) throw new Error("Cloud AI quota safeguards are unavailable. No generation request was sent.");
    if (reserved !== true) throw new Error("Cloud AI daily quota reached. No generation request was sent.");
    const raw = await runWorkersAI("image",{prompt:brief,steps:4});
    const dataUrl = readFluxPhoto(raw);
    const uploaded = await handleTool("brandmind_upload_media",{
      brandId,filename:"brandmind-design-"+Date.now()+".jpg",mimeType:"image/jpeg",
      dataBase64:dataUrl.slice("data:image/jpeg;base64,".length)
    },userId) as {media?:{url?:string}};
    if (!uploaded.media?.url) throw new Error("Generated image could not be saved in BrandMind.");
    return {brandId,imageUrl:uploaded.media.url,width,height,provider:"cloudflare",savedToMedia:true,
      editableDesignProject:false,published:false};
  }

  if (name === "brandmind_publish_now") {
    const brandId = typeof args.brandId === "string" ? args.brandId : "";
    if (!brandIds.includes(brandId)) throw new Error("Brand is not in the connected BrandMind workspace.");
    const socialAccountIds = Array.isArray(args.socialAccountIds) ? args.socialAccountIds.filter((v): v is string => typeof v === "string") : [];
    if (!socialAccountIds.length) throw new Error("At least one socialAccountId is required.");
    const title = typeof args.title === "string" ? args.title.trim() : "";
    const caption = typeof args.caption === "string" ? args.caption.trim() : "";
    if (!title || !caption) throw new Error("title and caption are required.");
    const { data: accounts, error: accountsError } = await admin
      .from("social_accounts")
      .select("id,platform,provider_account_id,access_token_encrypted,refresh_token_encrypted,token_expires_at,refresh_token_expires_at,metadata,account_name,username,status")
      .eq("brand_id", brandId)
      .in("id", socialAccountIds)
      .eq("status", "connected");
    if (accountsError) throw new Error(accountsError.message);
    if (!accounts || accounts.length !== socialAccountIds.length) throw new Error("One or more selected social accounts are unavailable or disconnected.");

    if (!delegated?.accessToken || !delegated.resourceOrigin) {
      throw new Error("Publishing requires a signed BrandMind OAuth connection. Reconnect BrandMind and grant publishing permission.");
    }
    const publishUrl = internalPublishingUrl(delegated.resourceOrigin, process.env.NEXT_PUBLIC_APP_URL ?? "");
    if (!publishUrl) {
      throw new Error("BrandMind publishing URL must match the authorized OAuth server origin. Check NEXT_PUBLIC_APP_URL.");
    }
    let mediaUrls = Array.isArray(args.mediaUrls) ? args.mediaUrls.filter((v): v is string => typeof v === "string") : [];
    const mediaBase64 = typeof args.mediaBase64 === "string" ? args.mediaBase64.trim() : "";
    if (mediaBase64) {
      const uploaded = await handleTool("brandmind_upload_media", {
        brandId,
        filename: typeof args.mediaFilename === "string" && args.mediaFilename.trim() ? args.mediaFilename.trim() : "brandmind-post.png",
        mimeType: typeof args.mediaMimeType === "string" && args.mediaMimeType.trim() ? args.mediaMimeType.trim() : "image/png",
        dataBase64: mediaBase64,
      }, userId) as { media?: { url?: string } };
      const uploadedUrl = uploaded.media?.url;
      if (!uploadedUrl) throw new Error("Media upload completed without a public URL.");
      mediaUrls = [uploadedUrl, ...mediaUrls.filter((url) => url !== uploadedUrl)];
    }

    const savedContentId = typeof args.contentId === "string" && args.contentId.trim() ? args.contentId.trim() : "";
    const idempotencyKey = typeof args.idempotencyKey === "string" && args.idempotencyKey.trim() ? args.idempotencyKey.trim() : "";
    if (!savedContentId && !idempotencyKey) {
      throw new Error("Publishing a new post requires a stable idempotencyKey UUID or a saved contentId. Create the draft first or keep the same request key through retries.");
    }
    // Carry the actual user-authorized OAuth access token across the same-origin
    // server-to-server call. Never use a development impersonation header in production.
    const response = await fetch(publishUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${delegated.accessToken}`,
      },
      body: JSON.stringify({
        brandId,
        socialAccountIds,
        title,
        caption,
        hashtags: Array.isArray(args.hashtags) ? args.hashtags : [],
        mediaUrls,
        contentId: savedContentId || undefined,
        idempotencyKey: idempotencyKey || undefined,
        objective: typeof args.objective === "string" ? args.objective : undefined,
        sourceUrl: typeof args.sourceUrl === "string" ? args.sourceUrl : undefined,
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(45_000),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok && !result?.results) throw new Error(result?.error ?? `Publishing failed (${response.status}).`);
    return result;
  }

  throw new Error(`Unknown BrandMind tool: ${name}`);
}

export async function POST(request: Request) {
  if (!isAllowedMcpOrigin(request.headers.get("origin"), new URL(request.url).origin,
    process.env.NODE_ENV !== "production")) {
    return NextResponse.json({ error: "Origin not allowed" }, {
      status: 403, headers: { "Cache-Control": "no-store" },
    });
  }
  let body: JsonRpcRequest;
  try {
    body = await request.json() as JsonRpcRequest;
  } catch {
    return NextResponse.json({ error: "Invalid JSON." }, { status: 400 });
  }

  const id = body.id ?? null;
  const method = body.method ?? "";

  if (method === "initialize") {
    return jsonRpc(id, {
      protocolVersion: PROTOCOL_VERSION,
      capabilities: { tools: {} },
      serverInfo: { name: SERVER_NAME, version: SERVER_VERSION },
      instructions: "BrandMind is a brand-aware social planning and publishing operating system. Read Brand Intelligence before tailored work, inspect Plan Studio before changing plans, and use planning tools to save ideas or campaigns. Content can be created, edited, scheduled, moved, canceled, published, monitored, retried, and analyzed through BrandMind tools. Treat delete, disconnect, schedule, cancel, retry, and publish as consequential actions and follow the connected client confirmation policy. Before publishing, list accounts and require a clear user request or an already-authorized automation.",
    });
  }

  if (method === "notifications/initialized") return new NextResponse(null, { status: 202 });

  if (method === "ping") return jsonRpc(id, {});

  if (method === "tools/list") {
    // OAuth discovery must happen at the HTTP layer. A JSON-RPC tool error with
    // HTTP 200 cannot trigger most clients' login connection flow.
    const auth = authenticate(request);
    if (!auth) {
      return NextResponse.json({ error: "invalid_token", error_description: "Connect your BrandMind account." }, {
        status: 401,
        headers: {
          "WWW-Authenticate": mcpAuthChallengeHeader(request.url),
          "Cache-Control": "no-store",
        },
      });
    }
    if (!auth.scopes.has("brandmind:read")) {
      return NextResponse.json({ error: "insufficient_scope" }, {
        status: 403,
        headers: {
          "WWW-Authenticate": mcpAuthChallengeHeader(request.url, "insufficient_scope", "brandmind:read"),
          "Cache-Control": "no-store",
        },
      });
    }
    return jsonRpc(id, { tools: tools.map(tool => ({
      ...tool,
      securitySchemes: [{ type: "oauth2", scopes: [requiredToolScope(tool.name)] }],
      annotations: publicationAnnotations(tool.name),
    })) });
  }

  if (method === "tools/call") {
    const auth = authenticate(request);
    if (!auth) {
      return NextResponse.json({ error: "invalid_token", error_description: "Connect BrandMind to use private tools." }, {
        status: 401,
        headers: {
          "WWW-Authenticate": mcpAuthChallengeHeader(request.url),
          "Cache-Control": "no-store",
        },
      });
    }

    const params = body.params ?? {};
    const name = typeof params.name === "string" ? params.name : "";
    const args = params.arguments && typeof params.arguments === "object" ? params.arguments as Record<string, unknown> : {};
    const requiredScope = requiredToolScope(name);

    if (!toolIsAuthorized(auth.scopes, name)) {
      return NextResponse.json({
        error: "insufficient_scope",
        error_description: `Grant the ${requiredScope} permission to use this BrandMind tool.`,
      }, {
        status: 403,
        headers: {
          "WWW-Authenticate": mcpAuthChallengeHeader(request.url, "insufficient_scope", requiredScope),
          "Cache-Control": "no-store",
        },
      });
    }

    const startedAt = Date.now();
    const boundary = evaluateAssistantApprovalBoundary(name, requiredScope);
    let resolvedWorkspaceId: string | null = null;
    try {
      const scopeWorkspaces = await workspaceSnapshot(auth.userId).catch(() => []);
      const argBrandId = typeof args.brandId === "string" ? args.brandId : "";
      resolvedWorkspaceId =
        scopeWorkspaces.find((w) => Array.isArray(w.brands) && w.brands.some((b) => b.id === argBrandId))?.id ??
        scopeWorkspaces[0]?.id ??
        null;

      const result = await handleTool(
        name, args, auth.userId,
        auth.delegatedAccessToken
          ? { accessToken: auth.delegatedAccessToken, resourceOrigin: new URL(request.url).origin }
          : undefined,
      );
      if (resolvedWorkspaceId) {
        await recordAssistantRun({
          workspaceId: resolvedWorkspaceId,
          brandId: argBrandId || null,
          userId: auth.userId,
          assistantName: "mcp-client",
          actionName: name,
          scopesUsed: Array.from(auth.scopes),
          approvalStatus: boundary.requiresExplicitUserApproval ? "user_confirmed" : "not_required",
          status: "completed",
          durationMs: Date.now() - startedAt,
          requestSummary: { riskLevel: boundary.riskLevel },
        });
      }
      return jsonRpc(id, {
        content: [{ type: "text", text: JSON.stringify(result) }],
        structuredContent: result,
      });
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : "BrandMind tool failed.";
      if (resolvedWorkspaceId) {
        await recordAssistantRun({
          workspaceId: resolvedWorkspaceId,
          brandId: typeof args.brandId === "string" ? args.brandId : null,
          userId: auth.userId,
          assistantName: "mcp-client",
          actionName: name,
          scopesUsed: Array.from(auth.scopes),
          approvalStatus: boundary.requiresExplicitUserApproval ? "user_confirmed" : "not_required",
          status: "failed",
          errorMessage: errorMsg,
          durationMs: Date.now() - startedAt,
          requestSummary: { riskLevel: boundary.riskLevel },
        });
      }
      return jsonRpc(id, {
        content: [{ type: "text", text: errorMsg }],
        isError: true,
      });
    }
  }

  return errorRpc(id, -32601, `Method not found: ${method}`);
}

// This MCP server uses JSON-RPC request/response POSTs. It does not offer a
// server-initiated SSE stream. Streamable HTTP requires GET to return an SSE
// stream or 405; do not send an unrelated health JSON response on the MCP URL.
export async function GET() {
  return new NextResponse(null, {
    status: 405,
    headers: { Allow: "POST", "Cache-Control": "no-store" },
  });
}
