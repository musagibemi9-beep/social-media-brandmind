import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { loadMcpWorkspaceScope } from "@/lib/mcp/ai-actions";
import { decryptSocialToken } from "@/lib/social/social-token-crypto";
import { getLatestSocialPerformance, getSocialAnalyticsHealth, getTopContentPerformance, syncSocialPostPerformance } from "@/lib/analytics/social-performance";
import { listOpenOperationalEvents, resolveOperationalEvent } from "@/lib/operations/monitoring";
import { getPublishingAuthorizationHealth, getPublishingRecoveryGuidance } from "@/lib/publishing/recovery-guidance";
import { getRecordedRetryBlock } from "@/lib/publishing/uncertain-publish";
import { validatePublishingPreflight } from "@/lib/social/publishing-preflight";
import { reconcileContentPublishingState } from "@/lib/publishing/reconcile-content-state";
import { evaluateWorkerHeartbeats, type WorkerHeartbeatRow } from "@/lib/operations/health";
import { inferAnalyticsPermissionState } from "@/lib/social/social-scopes";
import { checkBrandSocialSlotCapacity, checkWorkspacePublicationAllowance } from "@/lib/billing/entitlements";

type Scope = {
  workspaceIds: string[];
  brandIds: string[];
  brandToWorkspace: Map<string, string>;
};

async function userScope(userId: string): Promise<Scope> {
  const workspaces = await loadMcpWorkspaceScope(userId);
  const brandIds: string[] = [];
  const brandToWorkspace = new Map<string, string>();
  for (const workspace of workspaces) {
    for (const brand of workspace.brands) {
      brandIds.push(brand.id);
      brandToWorkspace.set(brand.id, workspace.id);
    }
  }
  return { workspaceIds: workspaces.map((workspace) => workspace.id), brandIds, brandToWorkspace };
}

async function requireBrand(userId: string, brandId: string) {
  const scope = await userScope(userId);
  if (!brandId || !scope.brandIds.includes(brandId)) {
    throw new Error("Brand is not in the connected BrandMind workspace.");
  }
  return scope;
}

async function requireContent(userId: string, contentId: string) {
  const admin = createAdminClient();
  const scope = await userScope(userId);
  const { data, error } = await admin
    .from("content_items")
    .select("*")
    .eq("id", contentId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data || !scope.brandIds.includes(data.brand_id)) {
    throw new Error("Content was not found in the connected BrandMind workspace.");
  }
  return { scope, item: data };
}

async function requireTarget(userId: string, targetId: string) {
  const admin = createAdminClient();
  const scope = await userScope(userId);
  const { data: target, error } = await admin
    .from("content_targets")
    .select("id,content_id,social_account_id,status,scheduled_at,published_at,provider_post_id,last_error,attempt_count,created_at,updated_at")
    .eq("id", targetId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!target) throw new Error("Publishing destination was not found.");

  const { data: content, error: contentError } = await admin
    .from("content_items")
    .select("id,brand_id,title,status")
    .eq("id", target.content_id)
    .maybeSingle();
  if (contentError) throw new Error(contentError.message);
  if (!content || !scope.brandIds.includes(content.brand_id)) {
    throw new Error("Publishing destination is outside the connected BrandMind workspace.");
  }
  return { scope, target, content };
}

async function requireConnectedTargetAccount(target: { social_account_id: string }) {
  const admin = createAdminClient();
  const { data: account, error } = await admin
    .from("social_accounts")
    .select("id,platform,account_name,username,status,last_error,token_expires_at,refresh_token_encrypted,refresh_token_expires_at")
    .eq("id", target.social_account_id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!account) throw new Error("The publishing destination's social account no longer exists.");

  const authorization = getPublishingAuthorizationHealth({
    accountStatus: account.status,
    tokenExpiresAt: account.token_expires_at,
    hasRefreshToken: Boolean(account.refresh_token_encrypted),
    refreshTokenExpiresAt: account.refresh_token_expires_at,
  });
  if (!authorization.usable) {
    const label = account.account_name || account.username || account.platform;
    throw new Error(`Reconnect ${label} before retrying or rescheduling this destination. ${authorization.reason ?? ""}`.trim());
  }
  return account;
}

export async function getMcpContent(userId: string, input: { contentId: string }) {
  const { item } = await requireContent(userId, input.contentId);
  const admin = createAdminClient();
  const { data: targets, error } = await admin
    .from("content_targets")
    .select("id,social_account_id,status,scheduled_at,published_at,provider_post_id,last_error,attempt_count")
    .eq("content_id", item.id)
    .order("created_at", { ascending: true });
  if (error) throw new Error(error.message);
  return { item, targets: targets ?? [] };
}

export async function updateMcpContent(userId: string, input: {
  contentId: string;
  title?: string;
  caption?: string;
  hashtags?: string[];
  objective?: string | null;
  platform?: string;
  format?: string;
  sourceUrl?: string | null;
  mediaUrls?: string[];
  status?: "draft" | "approved" | "archived";
}) {
  const { item } = await requireContent(userId, input.contentId);
  const updates: Record<string, unknown> = {};
  if (typeof input.title === "string") updates.title = input.title.trim().slice(0, 300) || item.title;
  if (typeof input.caption === "string") updates.caption = input.caption.slice(0, 30000);
  if (Array.isArray(input.hashtags)) updates.hashtags = input.hashtags.filter((value) => typeof value === "string").slice(0, 60);
  if (input.objective !== undefined) updates.objective = typeof input.objective === "string" ? input.objective.slice(0, 500) : null;
  if (typeof input.platform === "string") updates.platform = input.platform.slice(0, 120);
  if (typeof input.format === "string") updates.format = input.format.slice(0, 120);
  if (input.sourceUrl !== undefined) updates.source_url = typeof input.sourceUrl === "string" ? input.sourceUrl.slice(0, 2000) : null;
  if (Array.isArray(input.mediaUrls)) {
    const media = input.mediaUrls.filter((value) => typeof value === "string" && /^https?:\/\//i.test(value)).slice(0, 20);
    updates.media_urls = media;
  }
  if (input.status) updates.status = input.status;

  if (!Object.keys(updates).length) throw new Error("No editable content fields were provided.");

  const admin = createAdminClient();
  const { data, error } = await admin.rpc("update_editable_content_item", {
    p_content_id: item.id,
    p_actor_id: userId,
    p_expected_brand_id: item.brand_id,
    p_updates: updates,
  });
  if (error) {
    if (error.code === "23514" || error.message.includes("CONTENT_HISTORY_LOCKED")) {
      throw new Error("This content has publishing history and cannot be rewritten through this tool. Create a new draft instead.");
    }
    throw new Error(error.message);
  }
  if (!data) throw new Error("Content state changed while saving. Refresh before editing.");
  return { item: data };
}

export async function deleteMcpContent(userId: string, input: { contentId: string }) {
  const { item } = await requireContent(userId, input.contentId);
  const admin = createAdminClient();
  const { error } = await admin.rpc("delete_safe_content_item", {
    p_content_id: item.id,
    p_actor_id: userId,
  });
  if (error) {
    if (error.code === "23514" || error.code === "23503" || error.message.includes("CONTENT_DELETE_BLOCKED")) {
      throw new Error("This content has an active or unverified publishing attempt and cannot be deleted until resolved.");
    }
    throw new Error(error.message);
  }
  return {
    deleted: true,
    contentId: item.id,
    warning: "Deleting from BrandMind does not remove posts already published on social platforms.",
  };
}

export async function getMcpCalendar(userId: string, input: {
  brandId?: string;
  start?: string;
  end?: string;
  limit?: number;
}) {
  const scope = await userScope(userId);
  const brandIds = input.brandId ? [input.brandId] : scope.brandIds;
  if (input.brandId && !scope.brandIds.includes(input.brandId)) {
    throw new Error("Brand is not in the connected BrandMind workspace.");
  }
  if (!brandIds.length) return { items: [] };

  const admin = createAdminClient();
  const { data: content, error: contentError } = await admin
    .from("content_items")
    .select("id,brand_id,title,caption,status,media_urls,scheduled_at,published_at")
    .in("brand_id", brandIds);
  if (contentError) throw new Error(contentError.message);
  const contentIds = (content ?? []).map((item) => item.id);
  if (!contentIds.length) return { items: [] };

  let query = admin
    .from("content_targets")
    .select("id,content_id,social_account_id,status,scheduled_at,published_at,provider_post_id,last_error,attempt_count")
    .in("content_id", contentIds)
    .not("scheduled_at", "is", null)
    .order("scheduled_at", { ascending: true })
    .limit(Math.min(Math.max(Number(input.limit ?? 200), 1), 500));

  if (typeof input.start === "string" && input.start) query = query.gte("scheduled_at", input.start);
  if (typeof input.end === "string" && input.end) query = query.lte("scheduled_at", input.end);

  const { data: targets, error } = await query;
  if (error) throw new Error(error.message);

  const accountIds = [...new Set((targets ?? []).map((target) => target.social_account_id))];
  const { data: accounts, error: accountError } = accountIds.length
    ? await admin.from("social_accounts").select("id,brand_id,platform,account_name,username,status").in("id", accountIds)
    : { data: [], error: null };
  if (accountError) throw new Error(accountError.message);

  const contentById = new Map((content ?? []).map((item) => [item.id, item]));
  const accountById = new Map((accounts ?? []).map((account) => [account.id, account]));

  return {
    items: (targets ?? []).map((target) => ({
      ...target,
      content: contentById.get(target.content_id) ?? null,
      account: accountById.get(target.social_account_id) ?? null,
    })),
  };
}

async function validateScheduleInputs(userId: string, contentId: string, socialAccountIds: string[]) {
  if (!socialAccountIds.length) throw new Error("Select at least one social account.");
  const { item } = await requireContent(userId, contentId);
  if (["published", "partial", "publishing", "failed", "needs_review", "archived"].includes(item.status)) {
    throw new Error("Published, active, or historical content cannot be scheduled directly. Create a new draft instead.");
  }
  const admin = createAdminClient();
  const { data: accounts, error } = await admin
    .from("social_accounts")
    .select("id,brand_id,status,platform,account_name,username,token_expires_at,refresh_token_encrypted,refresh_token_expires_at")
    .in("id", socialAccountIds);
  if (error) throw new Error(error.message);
  if (!accounts || accounts.length !== socialAccountIds.length) throw new Error("One or more social accounts were not found.");
  if (accounts.some((account) => account.brand_id !== item.brand_id)) {
    throw new Error("All destinations must belong to the same brand as the content.");
  }
  const unusableAccount = accounts.find((account) => !getPublishingAuthorizationHealth({
    accountStatus: account.status,
    tokenExpiresAt: account.token_expires_at,
    hasRefreshToken: Boolean(account.refresh_token_encrypted),
    refreshTokenExpiresAt: account.refresh_token_expires_at,
  }).usable);
  if (unusableAccount) {
    const label = unusableAccount.account_name || unusableAccount.username || unusableAccount.platform;
    throw new Error(`Reconnect ${label} before scheduling content.`);
  }
  for (const account of accounts) {
    const validation = validatePublishingPreflight({
      platform: account.platform, caption: item.caption ?? "",
      mediaUrls: Array.isArray(item.media_urls) ? item.media_urls : [],
    });
    if (!validation.valid) throw new Error(validation.message);
  }
  return { item, accounts };
}

export async function scheduleMcpContent(userId: string, input: {
  contentId: string;
  socialAccountIds: string[];
  scheduledAt: string;
}) {
  const scheduledAt = Date.parse(input.scheduledAt);
  if (!Number.isFinite(scheduledAt) || scheduledAt <= Date.now()) throw new Error("scheduledAt must be a valid future time.");

  const ids = [...new Set(input.socialAccountIds.filter((value) => typeof value === "string" && value.trim()).map((value) => value.trim()))];
  const { item } = await validateScheduleInputs(userId, input.contentId, ids);
  const scope = await userScope(userId);
  const workspaceId = scope.brandToWorkspace.get(item.brand_id);
  if (!workspaceId) throw new Error("Workspace could not be resolved for this brand.");
  const pubAllowance = await checkWorkspacePublicationAllowance(workspaceId, ids.length);
  if (!pubAllowance.ok) throw new Error(pubAllowance.message);

  const admin = createAdminClient();
  const rows = ids.map((socialAccountId) => ({
    content_id: item.id,
    social_account_id: socialAccountId,
    status: "queued",
    scheduled_at: new Date(scheduledAt).toISOString(),
    last_error: null,
    updated_at: new Date().toISOString(),
  }));

  const { data, error } = await admin
    .from("content_targets")
    .insert(rows)
    .select("id,content_id,social_account_id,status,scheduled_at");
  if (error?.code === "23514") throw new Error("Published, active, or historical content cannot be scheduled directly. Create a new draft instead.");
  if (error?.code === "23505") throw new Error("A selected destination already has a publishing record. Open its schedule or publishing history.");
  if (error) throw new Error(error.message);

  await reconcileContentPublishingState(item.id);
  return { scheduled: true, targets: data ?? [] };
}

export async function rescheduleMcpTarget(userId: string, input: { targetId: string; scheduledAt: string }) {
  const timestamp = Date.parse(input.scheduledAt);
  if (!Number.isFinite(timestamp) || timestamp <= Date.now()) throw new Error("scheduledAt must be a valid future time.");
  const { target, content } = await requireTarget(userId, input.targetId);
  if (target.status !== "queued") {
    throw new Error("Only a queued destination can be rescheduled.");
  }
  const account = await requireConnectedTargetAccount(target);
  const { item } = await requireContent(userId, content.id);
  const validation = validatePublishingPreflight({
    platform: account.platform, caption: item.caption ?? "",
    mediaUrls: Array.isArray(item.media_urls) ? item.media_urls : [],
  });
  if (!validation.valid) throw new Error(validation.message);

  const admin = createAdminClient();
  const value = new Date(timestamp).toISOString();
  const { data, error } = await admin
    .from("content_targets")
    .update({ status: "queued", scheduled_at: value, last_error: null, updated_at: new Date().toISOString() })
    .eq("id", target.id)
    .eq("status", "queued")
    .eq("updated_at", target.updated_at)
    .is("provider_post_id", null)
    .is("published_at", null)
    .select("id,content_id,social_account_id,status,scheduled_at")
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("This destination changed. Refresh its publishing history.");

  await reconcileContentPublishingState(content.id);
  return { rescheduled: true, target: data };
}

export async function cancelMcpSchedule(userId: string, input: { targetId: string }) {
  const { target, content } = await requireTarget(userId, input.targetId);
  if (target.status !== "queued") {
    throw new Error("Only a queued destination can be canceled.");
  }

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("content_targets")
    .update({ status: "canceled", scheduled_at: null, last_error: null, updated_at: new Date().toISOString() })
    .eq("id", target.id)
    .eq("status", "queued")
    .eq("updated_at", target.updated_at)
    .is("provider_post_id", null)
    .is("published_at", null)
    .select("id,content_id,social_account_id,status,scheduled_at")
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("This destination changed. Refresh its publishing history.");

  await reconcileContentPublishingState(content.id);
  return { canceled: true, target: data };
}

export async function getMcpPublishingStatus(userId: string, input: {
  contentId?: string;
  targetId?: string;
  status?: string;
  limit?: number;
}) {
  const scope = await userScope(userId);
  const admin = createAdminClient();
  const { data: content, error: contentError } = await admin
    .from("content_items")
    .select("id,brand_id,title,status,scheduled_at,published_at")
    .in("brand_id", scope.brandIds);
  if (contentError) throw new Error(contentError.message);
  let allowedContent = content ?? [];
  if (input.contentId) allowedContent = allowedContent.filter((item) => item.id === input.contentId);
  const ids = allowedContent.map((item) => item.id);
  if (!ids.length) return { targets: [] };

  let query = admin
    .from("content_targets")
    .select("id,content_id,social_account_id,status,scheduled_at,published_at,provider_post_id,last_error,attempt_count,created_at,updated_at")
    .in("content_id", ids)
    .order("updated_at", { ascending: false })
    .limit(Math.min(Math.max(Number(input.limit ?? 100), 1), 300));
  if (input.targetId) query = query.eq("id", input.targetId);
  if (input.status) query = query.eq("status", input.status);
  const { data: targets, error } = await query;
  if (error) throw new Error(error.message);

  const targetIds = (targets ?? []).map((target) => target.id);
  const { data: attempts, error: attemptsError } = targetIds.length
    ? await admin
        .from("publishing_attempts")
        .select("id,content_target_id,status,error_message,created_at")
        .in("content_target_id", targetIds)
        .order("created_at", { ascending: false })
    : { data: [], error: null };
  if (attemptsError) throw new Error(attemptsError.message);

  return {
    targets: targets ?? [],
    attempts: attempts ?? [],
  };
}

export async function retryMcpPublishing(userId: string, input: { targetId: string }) {
  const { scope, target } = await requireTarget(userId, input.targetId);
  if (target.status !== "failed") throw new Error("Only failed publishing destinations can be retried.");
  const retryBlock=getRecordedRetryBlock({providerPostId:target.provider_post_id,publishedAt:target.published_at,lastError:target.last_error});
  if(retryBlock)throw new Error(retryBlock);
  const account = await requireConnectedTargetAccount(target);
  const { item } = await requireContent(userId, target.content_id);
  const validation = validatePublishingPreflight({
    platform: account.platform, caption: item.caption ?? "",
    mediaUrls: Array.isArray(item.media_urls) ? item.media_urls : [],
  });
  if (!validation.valid) throw new Error(validation.message);

  const workspaceId = scope.brandToWorkspace.get(item.brand_id);
  if (!workspaceId) throw new Error("Workspace could not be resolved for this brand.");
  const pubAllowance = await checkWorkspacePublicationAllowance(workspaceId, 1);
  if (!pubAllowance.ok) throw new Error(pubAllowance.message);

  const admin = createAdminClient();
  const now = new Date().toISOString();
  const { data, error } = await admin
    .from("content_targets")
    .update({ status: "queued", scheduled_at: now, last_error: null, updated_at: now })
    .eq("id", target.id)
    .eq("status", "failed")
    .eq("updated_at",target.updated_at)
    .is("provider_post_id",null)
    .is("published_at",null)
    .select("id,status,scheduled_at")
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("The publishing destination changed before it could be retried.");
  let summaryWarning: string | null = null;
  try {
    await reconcileContentPublishingState(target.content_id);
  } catch {
    summaryWarning = "Retry queued, but the content summary could not be updated.";
  }
  return { queued: true, target: data, ...(summaryWarning ? { summaryWarning } : {}) };
}

export async function dismissMcpFailedPublishing(userId: string, input: { targetId: string }) {
  const { target } = await requireTarget(userId, input.targetId);
  if (target.status !== "failed") {
    throw new Error("Only failed publishing destinations can be dismissed.");
  }

  const result = await cancelMcpSchedule(userId, input);
  await resolveOperationalEvent("publishing-target:" + target.id);
  return {
    dismissed: true,
    target: result.target,
    note: "The failed destination was canceled and will not be published unless it is explicitly scheduled again.",
  };
}

export async function getMcpAnalyticsHealth(userId: string, input: { brandId?: string }) {
  const scope = await userScope(userId);
  const brandIds = input.brandId ? [input.brandId] : scope.brandIds;
  if (input.brandId && !scope.brandIds.includes(input.brandId)) {
    throw new Error("Brand is not in the connected BrandMind workspace.");
  }
  return getSocialAnalyticsHealth({ brandIds });
}

export async function getMcpOperationalAnalytics(userId: string, input: {
  brandId?: string;
  days?: number;
}) {
  const scope = await userScope(userId);
  const brandIds = input.brandId ? [input.brandId] : scope.brandIds;
  if (input.brandId && !scope.brandIds.includes(input.brandId)) throw new Error("Brand is not in the connected BrandMind workspace.");
  const days = Math.min(Math.max(Number(input.days ?? 30), 1), 365);
  const since = new Date(Date.now() - days * 86400000).toISOString();
  const admin = createAdminClient();

  const [
    { data: content, error: contentError },
    { data: accounts, error: accountError },
    { data: learning, error: learningError },
    { data: learningProfiles, error: learningProfilesError },
  ] = await Promise.all([
    admin.from("content_items").select("id,brand_id,status,platform,created_at,published_at").in("brand_id", brandIds).gte("created_at", since),
    admin.from("social_accounts").select("id,brand_id,platform,status,account_name,username").in("brand_id", brandIds),
    admin.from("brandmind_learning_events").select("brand_id,event_type,metadata,created_at").in("brand_id", brandIds).gte("created_at", since),
    admin.from("brandmind_learning_profiles").select("brand_id,event_counts,feedback_category_counts,platform_counts,last_event_at,updated_at").in("brand_id", brandIds),
  ]);
  if (contentError) throw new Error(contentError.message);
  if (accountError) throw new Error(accountError.message);
  if (learningError) throw new Error(learningError.message);
  if (learningProfilesError) throw new Error(learningProfilesError.message);

  const contentIds = (content ?? []).map((item) => item.id);
  const { data: targets, error: targetsError } = contentIds.length
    ? await admin
        .from("content_targets")
        .select("id,content_id,social_account_id,status,scheduled_at,published_at,last_error,attempt_count")
        .in("content_id", contentIds)
    : { data: [], error: null };
  if (targetsError) throw new Error(targetsError.message);

  const byStatus = (content ?? []).reduce<Record<string, number>>((acc, item) => {
    acc[item.status] = (acc[item.status] ?? 0) + 1;
    return acc;
  }, {});
  const destinationStatus = (targets ?? []).reduce<Record<string, number>>((acc, target) => {
    acc[target.status] = (acc[target.status] ?? 0) + 1;
    return acc;
  }, {});
  const byPlatform = (accounts ?? []).reduce<Record<string, number>>((acc, account) => {
    acc[account.platform] = (acc[account.platform] ?? 0) + 1;
    return acc;
  }, {});

  const [socialPerformance, analyticsHealth, performanceIntelligence] = await Promise.all([
    getLatestSocialPerformance({ brandIds, days }),
    getSocialAnalyticsHealth({ brandIds }),
    getTopContentPerformance({ brandIds, days, limit: 10 }),
  ]);

  return {
    period: { days, since },
    content: {
      total: (content ?? []).length,
      byStatus,
      published: (content ?? []).filter((item) => item.status === "published").length,
    },
    destinations: {
      total: (targets ?? []).length,
      byStatus: destinationStatus,
      failed: (targets ?? []).filter((target) => target.status === "failed").map((target) => ({
        id: target.id,
        contentId: target.content_id,
        lastError: target.last_error,
        attempts: target.attempt_count,
      })),
    },
    accounts: {
      total: (accounts ?? []).length,
      connected: (accounts ?? []).filter((account) => account.status === "connected").length,
      byPlatform,
    },
    learning: {
      totalEvents: (learning ?? []).length,
      byType: (learning ?? []).reduce<Record<string, number>>((acc, event) => {
        acc[event.event_type] = (acc[event.event_type] ?? 0) + 1;
        return acc;
      }, {}),
      profiles: (learningProfiles ?? []).map((profile) => ({
        brandId: profile.brand_id,
        eventCounts: profile.event_counts ?? {},
        feedbackCategoryCounts: profile.feedback_category_counts ?? {},
        platformCounts: profile.platform_counts ?? {},
        lastEventAt: profile.last_event_at,
        updatedAt: profile.updated_at,
      })),
    },
    socialPerformance,
    analyticsHealth,
    performanceIntelligence,
    limitation: process.env.LINKEDIN_ENABLE_POST_ANALYTICS === "true"
      ? "Real post performance is supported for Facebook, Instagram, X, Bluesky, TikTok, and LinkedIn. TikTok requires video.list; LinkedIn requires r_member_postAnalytics."
      : "Real post performance is supported for Facebook, Instagram, X, Bluesky, and TikTok. LinkedIn post analytics is disabled until the LinkedIn app has Community Management API access.",
  };
}

export async function getMcpAttentionItems(userId: string, input: { brandId?: string; limit?: number }) {
  const scope = await userScope(userId);
  const brandIds = input.brandId ? [input.brandId] : scope.brandIds;
  if (input.brandId && !scope.brandIds.includes(input.brandId)) {
    throw new Error("Brand is not in the connected BrandMind workspace.");
  }

  const limit = Math.min(Math.max(Number(input.limit ?? 50), 1), 100);
  const admin = createAdminClient();
  const { data: content, error: contentError } = await admin
    .from("content_items")
    .select("id,brand_id,title,status")
    .in("brand_id", brandIds);
  if (contentError) throw new Error(contentError.message);

  const contentIds = (content ?? []).map((item) => item.id);
  const { data: targets, error: targetsError } = contentIds.length
    ? await admin
        .from("content_targets")
        .select("id,content_id,social_account_id,status,scheduled_at,last_error,attempt_count,updated_at,provider_post_id,published_at")
        .in("content_id", contentIds)
        .in("status", ["failed", "publishing", "needs_review"])
        .order("updated_at", { ascending: false })
        .limit(limit)
    : { data: [], error: null };
  if (targetsError) throw new Error(targetsError.message);

  const contentById = new Map((content ?? []).map((item) => [item.id, item]));

  const { data: workspaceAccounts, error: accountsError } = brandIds.length
    ? await admin
        .from("social_accounts")
        .select("id,brand_id,platform,account_name,username,status,last_error,token_expires_at,refresh_token_encrypted,refresh_token_expires_at,updated_at,scopes,metadata")
        .in("brand_id", brandIds)
        .order("updated_at", { ascending: false })
    : { data: [], error: null };
  if (accountsError) throw new Error(accountsError.message);

  const rawIncidents = await listOpenOperationalEvents({ brandIds, limit });
  const staleIncidentKeys: string[] = [];
  const incidents = rawIncidents.filter((incident) => {
    if (!incident.social_account_id) return true;
    const account = (workspaceAccounts ?? []).find((item) => item.id === incident.social_account_id);
    if (!account) return true;
    const metadata = account.metadata && typeof account.metadata === "object" && !Array.isArray(account.metadata)
      ? account.metadata as Record<string, unknown>
      : null;
    const stale = account.status === "disconnected" || metadata?.brandmindArchived === true;
    if (stale) staleIncidentKeys.push(incident.dedupe_key);
    return !stale;
  });

  if (staleIncidentKeys.length) {
    await Promise.all(staleIncidentKeys.map((key) => resolveOperationalEvent(key)));
  }

  const activeWorkspaceAccounts = (workspaceAccounts ?? []).filter((account) => {
    const metadata = account.metadata && typeof account.metadata === "object" && !Array.isArray(account.metadata)
      ? account.metadata as Record<string, unknown>
      : null;
    return account.status !== "disconnected" && metadata?.brandmindArchived !== true;
  });

  const accountById = new Map((workspaceAccounts ?? []).map((account) => [account.id, account]));
  const unhealthyAccounts = activeWorkspaceAccounts.flatMap((account) => {
    const analyticsHealth = account.metadata && typeof account.metadata === "object" && !Array.isArray(account.metadata)
      ? (account.metadata as Record<string, unknown>).analyticsHealth
      : null;
    const analyticsRecord = analyticsHealth && typeof analyticsHealth === "object" && !Array.isArray(analyticsHealth)
      ? analyticsHealth as Record<string, unknown>
      : null;
    const inferredAnalytics = inferAnalyticsPermissionState(account.platform, account.scopes, {
      linkedinPostAnalyticsEnabled: process.env.LINKEDIN_ENABLE_POST_ANALYTICS === "true",
    });
    const inferredOverridesStored =
      inferredAnalytics.status === "permission_required" || inferredAnalytics.status === "unsupported";
    const analyticsStatus = inferredOverridesStored
      ? inferredAnalytics.status
      : typeof analyticsRecord?.status === "string" ? analyticsRecord.status : inferredAnalytics.status;
    const analyticsMessage = inferredOverridesStored
      ? inferredAnalytics.message
      : typeof analyticsRecord?.message === "string" ? analyticsRecord.message : inferredAnalytics.message;

    const authorization = getPublishingAuthorizationHealth({
      accountStatus: account.status,
      tokenExpiresAt: account.token_expires_at,
      hasRefreshToken: Boolean(account.refresh_token_encrypted),
      refreshTokenExpiresAt: account.refresh_token_expires_at,
    });
    const connectionNeedsAttention = !authorization.usable;
    const analyticsNeedsAttention = analyticsStatus === "permission_required" || analyticsStatus === "error";
    if (!connectionNeedsAttention && !analyticsNeedsAttention) return [];

    return [{
      id: account.id,
      brandId: account.brand_id,
      platform: account.platform,
      accountName: account.account_name,
      username: account.username,
      status: account.status,
      lastError: account.last_error,
      tokenExpiresAt: account.token_expires_at,
      hasRefreshToken: Boolean(account.refresh_token_encrypted),
      refreshTokenExpiresAt: account.refresh_token_expires_at,
      authorizationMessage: authorization.reason,
      analyticsStatus,
      analyticsMessage,
      action: connectionNeedsAttention ? "reconnect_account" : "review_provider_permissions",
    }];
  });

  const { data: heartbeatRows, error: heartbeatError } = await admin
    .from("operational_heartbeats")
    .select("worker_key,status,last_started_at,last_succeeded_at,last_failed_at,last_error,last_duration_ms,metadata,updated_at")
    .order("worker_key");
  if (heartbeatError) throw new Error(heartbeatError.message);
  const workerHealth = evaluateWorkerHeartbeats((heartbeatRows ?? []) as WorkerHeartbeatRow[]);
  const unhealthyWorkers = workerHealth.filter((worker) => !worker.ok);

  const publishingTargets = (targets ?? [])
    .filter((target) => {
      const account = accountById.get(target.social_account_id) ?? null;
      if (!account) return true;
      const metadata = account.metadata && typeof account.metadata === "object" && !Array.isArray(account.metadata)
        ? account.metadata as Record<string, unknown>
        : null;
      return account.status !== "disconnected" && metadata?.brandmindArchived !== true;
    })
    .map((target) => {
      const account = accountById.get(target.social_account_id) ?? null;
      const recovery = getPublishingRecoveryGuidance({
        targetStatus: target.status,
        targetUpdatedAt: target.updated_at,
        providerPostId: target.provider_post_id,
        publishedAt: target.published_at,
        lastError: target.last_error,
        accountStatus: account?.status ?? null,
        tokenExpiresAt: account?.token_expires_at ?? null,
        hasRefreshToken: Boolean(account?.refresh_token_encrypted),
        refreshTokenExpiresAt: account?.refresh_token_expires_at ?? null,
      });

      return {
        ...target,
        content: contentById.get(target.content_id) ?? null,
        account: account ? {
          id: account.id,
          platform: account.platform,
          accountName: account.account_name,
          username: account.username,
          status: account.status,
          lastError: account.last_error,
          tokenExpiresAt: account.token_expires_at,
          hasRefreshToken: Boolean(account.refresh_token_encrypted),
          refreshTokenExpiresAt: account.refresh_token_expires_at,
        } : null,
        recovery,
      };
    });

  return {
    publishingTargets,
    incidents,
    accounts: unhealthyAccounts,
    workers: unhealthyWorkers,
    summary: {
      failedOrPublishingTargets: publishingTargets.length,
      needsReviewTargets: publishingTargets.filter((target) => target.status === "needs_review").length,
      retryableTargets: publishingTargets.filter((target) => target.recovery.action === "retry_publish").length,
      reconnectRequiredTargets: publishingTargets.filter((target) => target.recovery.action === "reconnect_account").length,
      stuckPublishingTargets: publishingTargets.filter((target) => target.recovery.action === "inspect_stuck_publish").length,
      openIncidents: incidents.length,
      criticalIncidents: incidents.filter((item) => item.severity === "critical").length,
      errorIncidents: incidents.filter((item) => item.severity === "error").length,
      warningIncidents: incidents.filter((item) => item.severity === "warning").length,
      unhealthyAccounts: unhealthyAccounts.length,
      reconnectRequiredAccounts: unhealthyAccounts.filter((item) => item.action === "reconnect_account").length,
      providerPermissionAccounts: unhealthyAccounts.filter((item) => item.action === "review_provider_permissions").length,
      unhealthyWorkers: unhealthyWorkers.length,
    },
  };
}

export async function disconnectMcpSocialAccount(userId: string, input: { brandId: string; socialAccountId: string }) {
  await requireBrand(userId, input.brandId);
  const admin = createAdminClient();
  const { data: account, error: lookupError } = await admin
    .from("social_accounts")
    .select("id,brand_id,platform,account_name,username,status")
    .eq("id", input.socialAccountId)
    .eq("brand_id", input.brandId)
    .maybeSingle();
  if (lookupError) throw new Error(lookupError.message);
  if (!account) throw new Error("Social account was not found in this brand.");

  const { error } = await admin
    .from("social_accounts")
    .update({ status: "disconnected", updated_at: new Date().toISOString() })
    .eq("id", account.id)
    .eq("brand_id", input.brandId);
  if (error) throw new Error(error.message);
  return { disconnected: true, account: { ...account, status: "disconnected" } };
}


export async function getMcpSocialConnectionLink(userId: string, input: {
  brandId: string;
  provider: "facebook" | "instagram" | "instagram-direct" | "linkedin" | "x" | "tiktok" | "bluesky";
  handle?: string;
}) {
  await requireBrand(userId, input.brandId);
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "");
  if (!baseUrl) throw new Error("NEXT_PUBLIC_APP_URL is not configured.");

  let path = "";
  if (input.provider === "tiktok") {
    path = "/api/social/oauth/tiktok/start?brandId=" + encodeURIComponent(input.brandId);
  } else if (input.provider === "bluesky") {
    const handle = typeof input.handle === "string" ? input.handle.trim().replace(/^@+/, "") : "";
    if (!handle) throw new Error("A Bluesky handle is required to start Bluesky connection.");
    path = "/api/social/oauth/bluesky/start?brandId=" + encodeURIComponent(input.brandId) + "&handle=" + encodeURIComponent(handle);
  } else if (input.provider === "instagram-direct") {
    path = "/api/social/oauth/instagram/start?mode=direct&brandId=" + encodeURIComponent(input.brandId);
  } else {
    path = "/api/social/oauth/" + encodeURIComponent(input.provider) + "/start?brandId=" + encodeURIComponent(input.brandId);
  }

  return {
    provider: input.provider,
    brandId: input.brandId,
    connectionUrl: baseUrl + path,
    requiresUserInteraction: true,
    note: "Open this URL in the user's browser. The social network requires the user to authenticate and grant permissions; an AI assistant must not bypass that provider consent step.",
  };
}


export async function listMcpConnectionCandidates(userId: string, input: { brandId: string }) {
  await requireBrand(userId, input.brandId);
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("social_connection_candidates")
    .select("id,brand_id,platform,provider_account_id,account_name,username,profile_url,metadata,expires_at,created_at")
    .eq("brand_id", input.brandId)
    .eq("user_id", userId)
    .is("selected_at", null)
    .gt("expires_at", new Date().toISOString())
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return { candidates: data ?? [] };
}

export async function connectMcpConnectionCandidates(userId: string, input: {
  brandId: string;
  candidateIds: string[];
}) {
  const scope = await requireBrand(userId, input.brandId);
  const workspaceId = scope.brandToWorkspace.get(input.brandId);
  if (!workspaceId) throw new Error("Workspace could not be resolved for this brand.");
  const ids = [...new Set(
    input.candidateIds
      .filter((value) => typeof value === "string" && value.trim())
      .map((value) => value.trim()),
  )];
  if (!ids.length) throw new Error("Select at least one connection candidate.");

  const admin = createAdminClient();
  const { data: candidates, error } = await admin
    .from("social_connection_candidates")
    .select("*")
    .eq("brand_id", input.brandId)
    .eq("user_id", userId)
    .in("id", ids)
    .is("selected_at", null)
    .gt("expires_at", new Date().toISOString());
  if (error) throw new Error(error.message);
  if (!candidates || candidates.length !== ids.length) {
    throw new Error("One or more selected connection candidates are missing, expired, or already used.");
  }

  const connected: Array<{ id: string; platform: string; accountName: string | null; username: string | null }> = [];
  for (const candidate of candidates) {
    const slotCapacity = await checkBrandSocialSlotCapacity({
      brandId: input.brandId,
      workspaceId,
      incomingPlatform: candidate.platform,
      incomingProviderAccountId: candidate.provider_account_id,
    });
    if (!slotCapacity.allowed) {
      throw new Error(slotCapacity.message ?? "Social account limit reached for this brand.");
    }

    if (candidate.platform === "facebook") {
      const token = await decryptSocialToken(candidate.access_token_encrypted);
      const response = await fetch(
        "https://graph.facebook.com/v24.0/" +
          encodeURIComponent(candidate.provider_account_id) +
          "?fields=id,name",
        {
          headers: { Authorization: "Bearer " + token },
          cache: "no-store",
          signal: AbortSignal.timeout(12_000),
        },
      );
      const data = await response.json().catch(() => ({}));
      if (!response.ok || data?.id !== candidate.provider_account_id) {
        const providerMessage =
          typeof data?.error?.message === "string"
            ? data.error.message
            : "Meta account verification failed.";
        throw new Error("Facebook Page verification failed: " + providerMessage);
      }
    }

    const { data: account, error: accountError } = await admin
      .from("social_accounts")
      .upsert({
        brand_id: candidate.brand_id,
        platform: candidate.platform,
        provider_account_id: candidate.provider_account_id,
        account_name: candidate.account_name,
        username: candidate.username,
        profile_url: candidate.profile_url,
        status: "connected",
        access_token_encrypted: candidate.access_token_encrypted,
        refresh_token_encrypted: null,
        token_expires_at: candidate.token_expires_at,
        refresh_token_expires_at: null,
        scopes: candidate.scopes ?? [],
        metadata: candidate.metadata ?? {},
        last_error: null,
        updated_at: new Date().toISOString(),
      }, { onConflict: "brand_id,platform,provider_account_id" })
      .select("id,platform,account_name,username")
      .single();
    if (accountError || !account) {
      if (accountError?.code === "23514" || /Social account limit reached/i.test(accountError?.message ?? "")) {
        throw new Error(accountError?.message || "Social account limit reached for this brand. Existing accounts remain safe.");
      }
      throw new Error(accountError?.message ?? "Unable to connect selected account.");
    }
    connected.push({
      id: account.id,
      platform: account.platform,
      accountName: account.account_name,
      username: account.username,
    });
  }

  const { error: selectedError } = await admin
    .from("social_connection_candidates")
    .update({ selected_at: new Date().toISOString() })
    .in("id", ids)
    .eq("user_id", userId)
    .eq("brand_id", input.brandId);
  if (selectedError) throw new Error(selectedError.message);

  return { connected: connected.length, accounts: connected };
}


export async function syncMcpSocialPerformance(userId: string, input: {
  brandId?: string;
  targetId?: string;
  socialAccountId?: string;
  limit?: number;
}) {
  const scope = await userScope(userId);
  const brandIds = input.brandId ? [input.brandId] : scope.brandIds;
  if (input.brandId && !scope.brandIds.includes(input.brandId)) {
    throw new Error("Brand is not in the connected BrandMind workspace.");
  }
  return syncSocialPostPerformance({
    brandIds,
    targetId: input.targetId,
    socialAccountId: input.socialAccountId,
    limit: input.limit,
  });
}


export async function getMcpSystemHealth(userId: string, input: {
  brandId?: string;
  limit?: number;
}) {
  const scope = await userScope(userId);
  const brandIds = input.brandId ? [input.brandId] : scope.brandIds;
  if (input.brandId && !scope.brandIds.includes(input.brandId)) {
    throw new Error("Brand is not in the connected BrandMind workspace.");
  }
  if (!brandIds.length) {
    return {
      status: "healthy",
      openIncidents: [],
      accountIssues: [],
      failedPublishing: [],
      pendingLearningEvents: 0,
    };
  }

  const admin = createAdminClient();
  const limit = Math.min(Math.max(Number(input.limit ?? 50), 1), 100);

  const [
    openIncidents,
    { data: accountIssues, error: accountError },
    { data: content, error: contentError },
    { count: pendingLearningEvents, error: learningError },
    { data: heartbeatRows, error: heartbeatError },
  ] = await Promise.all([
    listOpenOperationalEvents({ brandIds, limit }),
    admin
      .from("social_accounts")
      .select("id,brand_id,platform,account_name,username,status,last_error,updated_at")
      .in("brand_id", brandIds)
      .in("status", ["expired", "error"])
      .order("updated_at", { ascending: false })
      .limit(limit),
    admin
      .from("content_items")
      .select("id,brand_id,title")
      .in("brand_id", brandIds),
    admin
      .from("brandmind_learning_events")
      .select("id", { head: true, count: "exact" })
      .in("brand_id", brandIds)
      .is("processed_at", null),
    admin
      .from("operational_heartbeats")
      .select("worker_key,status,last_started_at,last_succeeded_at,last_failed_at,last_error,last_duration_ms,metadata,updated_at")
      .order("worker_key"),
  ]);

  if (accountError) throw new Error(accountError.message);
  if (contentError) throw new Error(contentError.message);
  if (learningError) throw new Error(learningError.message);
  if (heartbeatError) throw new Error(heartbeatError.message);

  const contentById = new Map((content ?? []).map((item) => [item.id, item]));
  const contentIds = [...contentById.keys()];
  const { data: failedTargets, error: failedTargetsError } = contentIds.length
    ? await admin
        .from("content_targets")
        .select("id,content_id,social_account_id,status,last_error,attempt_count,updated_at")
        .in("content_id", contentIds)
        .eq("status", "failed")
        .order("updated_at", { ascending: false })
        .limit(limit)
    : { data: [], error: null };
  if (failedTargetsError) throw new Error(failedTargetsError.message);

  const workerHealth = evaluateWorkerHeartbeats((heartbeatRows ?? []) as WorkerHeartbeatRow[]);
  const unhealthyWorkers = workerHealth.filter((worker) => !worker.ok);
  const hasCritical =
    openIncidents.some((event) => event.severity === "critical") ||
    unhealthyWorkers.some((worker) => worker.status === "error" || worker.status === "missing");
  const hasIssues =
    openIncidents.length > 0 ||
    unhealthyWorkers.length > 0 ||
    (accountIssues ?? []).length > 0 ||
    (failedTargets ?? []).length > 0 ||
    Number(pendingLearningEvents ?? 0) > 0;

  return {
    status: hasCritical ? "critical" : hasIssues ? "degraded" : "healthy",
    workers: workerHealth.map((worker) => ({
      key: worker.key,
      ok: worker.ok,
      status: worker.status,
      lastSucceededAt: worker.lastSucceededAt,
      ageMs: worker.ageMs,
      maxAgeMs: worker.maxAgeMs,
      lastDurationMs: worker.lastDurationMs,
      lastError: worker.lastError,
    })),
    openIncidents,
    accountIssues: accountIssues ?? [],
    failedPublishing: (failedTargets ?? []).map((target) => ({
      ...target,
      content: contentById.get(target.content_id) ?? null,
    })),
    pendingLearningEvents: pendingLearningEvents ?? 0,
  };
}
