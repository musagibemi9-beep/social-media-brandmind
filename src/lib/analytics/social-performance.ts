import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import { getValidSocialAccessToken } from "@/lib/social/social-token-lifecycle";
import { normalizeSocialScopes, inferAnalyticsPermissionState } from "@/lib/social/social-scopes";
import { recordOperationalEvent, resolveOperationalEvent } from "@/lib/operations/monitoring";

const META_VERSION = process.env.META_GRAPH_API_VERSION || "v24.0";
const LINKEDIN_VERSION = process.env.LINKEDIN_API_VERSION || "202608";
const LINKEDIN_POST_ANALYTICS_ENABLED = process.env.LINKEDIN_ENABLE_POST_ANALYTICS === "true";
const LINKEDIN_ANALYTICS_DISABLED_MESSAGE =
  "LinkedIn post analytics is not enabled for this BrandMind deployment. It requires LinkedIn Community Management API access before r_member_postAnalytics can be requested.";

type SocialAccount = {
  id: string;
  brand_id: string;
  platform: string;
  provider_account_id: string;
  access_token_encrypted: string | null;
  refresh_token_encrypted: string | null;
  token_expires_at: string | null;
  refresh_token_expires_at: string | null;
  metadata: Record<string, unknown> | null;
  scopes: string[] | null;
  status: string;
};

type ContentTarget = {
  id: string;
  content_id: string;
  social_account_id: string;
  provider_post_id: string;
  published_at: string | null;
};

type AnalyticsHealthStatus = "ready" | "permission_required" | "error" | "unsupported";

type AnalyticsHealth = {
  status: AnalyticsHealthStatus;
  lastCheckedAt: string;
  lastSuccessfulSyncAt: string | null;
  message: string | null;
};

function classifyAnalyticsError(message: string): "permission_required" | "unavailable" | "error" {
  if (/unavailable|not found|deleted|no longer exists/i.test(message)) {
    return "unavailable";
  }
  if (/permission|scope|access|authori[sz]|app review|reviewable feature|not allowed|forbidden/i.test(message)) {
    return "permission_required";
  }
  return "error";
}

async function disambiguateFacebookObjectError(account: SocialAccount, message: string) {
  const ambiguousObjectError = /\(#10\).*object does not exist.*missing permission|object does not exist.*reviewable feature/i.test(message);
  if (account.platform !== "facebook" || !ambiguousObjectError) return null;

  const scopes = normalizeSocialScopes(account.scopes);
  if (!scopes.includes("pages_read_engagement")) return "permission_required" as const;

  try {
    const token = await getValidSocialAccessToken(account);
    const url = new URL(`https://graph.facebook.com/${META_VERSION}/${encodeURIComponent(account.provider_account_id)}/feed`);
    url.searchParams.set("fields", "id");
    url.searchParams.set("limit", "1");
    url.searchParams.set("access_token", token);

    const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(10000) });
    if (response.ok) return "unavailable" as const;

    const payload = await response.json().catch(() => ({})) as Record<string, unknown>;
    const providerError = payload.error && typeof payload.error === "object" && !Array.isArray(payload.error)
      ? payload.error as Record<string, unknown>
      : null;
    const providerMessage = typeof providerError?.message === "string" ? providerError.message : "";
    if (/permission|scope|access|authori[sz]|app review|reviewable feature|not allowed|forbidden/i.test(providerMessage)) {
      return "permission_required" as const;
    }
  } catch {
    // Fall through to the original classification when the control probe itself
    // cannot be completed. The analytics sync should remain non-destructive.
  }

  return null;
}

function existingAnalyticsHealth(account: SocialAccount): AnalyticsHealth | null {
  const value = account.metadata?.analyticsHealth;
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  const status = record.status;
  if (status !== "ready" && status !== "permission_required" && status !== "error" && status !== "unsupported") return null;
  return {
    status,
    lastCheckedAt: typeof record.lastCheckedAt === "string" ? record.lastCheckedAt : "",
    lastSuccessfulSyncAt: typeof record.lastSuccessfulSyncAt === "string" ? record.lastSuccessfulSyncAt : null,
    message: typeof record.message === "string" ? record.message : null,
  };
}

async function saveAnalyticsHealth(
  account: SocialAccount,
  input: { status: AnalyticsHealthStatus; message?: string | null; successful?: boolean },
) {
  const admin = createAdminClient();
  const now = new Date().toISOString();
  const previous = existingAnalyticsHealth(account);
  const analyticsHealth: AnalyticsHealth = {
    status: input.status,
    lastCheckedAt: now,
    lastSuccessfulSyncAt: input.successful ? now : previous?.lastSuccessfulSyncAt ?? null,
    message: input.message ? input.message.slice(0, 700) : null,
  };
  const metadata = {
    ...(account.metadata ?? {}),
    analyticsHealth,
  };
  const { error } = await admin
    .from("social_accounts")
    .update({ metadata, updated_at: now })
    .eq("id", account.id);
  if (error) throw new Error(error.message);
  account.metadata = metadata;
}

export type NormalizedPostMetrics = {
  impressions: number;
  reach: number;
  likes: number;
  comments: number;
  shares: number;
  saves: number;
  clicks: number;
  videoViews: number;
  engagementRate: number | null;
  raw: Record<string, unknown>;
};

function count(value: unknown): number {
  if (typeof value === "number" && Number.isFinite(value)) return Math.max(0, Math.round(value));
  if (typeof value === "string") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return Math.max(0, Math.round(parsed));
  }
  return 0;
}

function summaryCount(value: unknown): number {
  if (!value || typeof value !== "object" || Array.isArray(value)) return 0;
  const record = value as Record<string, unknown>;
  if (record.summary && typeof record.summary === "object" && !Array.isArray(record.summary)) {
    return count((record.summary as Record<string, unknown>).total_count);
  }
  return 0;
}

function insightValue(payload: unknown, metric: string): number {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return 0;
  const data = (payload as Record<string, unknown>).data;
  if (!Array.isArray(data)) return 0;
  const row = data.find((item) => item && typeof item === "object" && !Array.isArray(item) && (item as Record<string, unknown>).name === metric) as Record<string, unknown> | undefined;
  if (!row || !Array.isArray(row.values) || !row.values.length) return 0;
  const latest = row.values[row.values.length - 1];
  if (!latest || typeof latest !== "object" || Array.isArray(latest)) return 0;
  const value = (latest as Record<string, unknown>).value;
  if (typeof value === "number" || typeof value === "string") return count(value);
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return Object.values(value as Record<string, unknown>).reduce<number>((sum, item) => sum + count(item), 0);
  }
  return 0;
}

function engagementRate(metrics: Omit<NormalizedPostMetrics, "engagementRate" | "raw">) {
  const engagement = metrics.likes + metrics.comments + metrics.shares + metrics.saves + metrics.clicks;
  const denominator = metrics.reach || metrics.impressions;
  if (!denominator) return null;
  return Math.round((engagement / denominator) * 10000) / 100;
}

async function graphJson(url: URL, token: string) {
  url.searchParams.set("access_token", token);
  const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(12000) });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const record = payload && typeof payload === "object" && !Array.isArray(payload) ? payload as Record<string, unknown> : {};
    const error = record.error && typeof record.error === "object" && !Array.isArray(record.error) ? record.error as Record<string, unknown> : null;
    const message = typeof error?.message === "string" ? error.message : `Provider analytics request failed (${response.status}).`;
    throw new Error(message);
  }
  return payload as Record<string, unknown>;
}

async function optionalInsights(base: string, objectId: string, token: string, metrics: string[]) {
  const url = new URL(`${base}/${encodeURIComponent(objectId)}/insights`);
  url.searchParams.set("metric", metrics.join(","));
  try {
    return await graphJson(url, token);
  } catch {
    const rows: unknown[] = [];
    for (const metric of metrics) {
      const single = new URL(`${base}/${encodeURIComponent(objectId)}/insights`);
      single.searchParams.set("metric", metric);
      try {
        const payload = await graphJson(single, token);
        if (Array.isArray(payload.data)) rows.push(...payload.data);
      } catch {
        // Metrics differ by media type and Graph API version. Unsupported
        // metrics are skipped so one provider change cannot block the sync.
      }
    }
    return { data: rows };
  }
}

async function fetchFacebookMetrics(account: SocialAccount, providerPostId: string, token: string): Promise<NormalizedPostMetrics> {
  const base = `https://graph.facebook.com/${META_VERSION}`;
  const objectUrl = new URL(`${base}/${encodeURIComponent(providerPostId)}`);
  objectUrl.searchParams.set("fields", "reactions.limit(0).summary(true),comments.limit(0).summary(true),shares");
  const object = await graphJson(objectUrl, token);

  const insights = await optionalInsights(base, providerPostId, token, [
    "post_impressions",
    "post_impressions_unique",
    "post_clicks",
    "post_video_views",
  ]);

  const shares = object.shares && typeof object.shares === "object" && !Array.isArray(object.shares)
    ? count((object.shares as Record<string, unknown>).count)
    : 0;

  const baseMetrics = {
    impressions: insightValue(insights, "post_impressions"),
    reach: insightValue(insights, "post_impressions_unique"),
    likes: summaryCount(object.reactions),
    comments: summaryCount(object.comments),
    shares,
    saves: 0,
    clicks: insightValue(insights, "post_clicks"),
    videoViews: insightValue(insights, "post_video_views"),
  };

  return {
    ...baseMetrics,
    engagementRate: engagementRate(baseMetrics),
    raw: {
      provider: "facebook",
      graphVersion: META_VERSION,
      accountId: account.provider_account_id,
      object,
      insights,
    },
  };
}

async function fetchInstagramMetrics(account: SocialAccount, providerPostId: string, token: string): Promise<NormalizedPostMetrics> {
  const directInstagram = account.metadata?.connectionMethod === "instagram_login";
  const base = directInstagram
    ? `https://graph.instagram.com/${META_VERSION}`
    : `https://graph.facebook.com/${META_VERSION}`;

  const objectUrl = new URL(`${base}/${encodeURIComponent(providerPostId)}`);
  objectUrl.searchParams.set("fields", "like_count,comments_count,media_type,permalink,timestamp");
  const object = await graphJson(objectUrl, token);
  const mediaType = typeof object.media_type === "string" ? object.media_type.toUpperCase() : "";

  const insights = await optionalInsights(base, providerPostId, token, [
    "impressions",
    "reach",
    "saved",
    "shares",
    "views",
    "total_interactions",
  ]);

  const baseMetrics = {
    impressions: insightValue(insights, "impressions"),
    reach: insightValue(insights, "reach"),
    likes: count(object.like_count),
    comments: count(object.comments_count),
    shares: insightValue(insights, "shares"),
    saves: insightValue(insights, "saved"),
    clicks: 0,
    videoViews: mediaType === "VIDEO" || mediaType === "REELS" ? insightValue(insights, "views") : 0,
  };

  return {
    ...baseMetrics,
    engagementRate: engagementRate(baseMetrics),
    raw: {
      provider: "instagram",
      graphVersion: META_VERSION,
      connectionMethod: directInstagram ? "instagram_login" : "facebook_login",
      object,
      insights,
    },
  };
}

async function fetchXMetrics(providerPostId: string, token: string): Promise<NormalizedPostMetrics> {
  const url = new URL(`https://api.x.com/2/tweets/${encodeURIComponent(providerPostId)}`);
  url.searchParams.set("tweet.fields", "public_metrics");
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
    signal: AbortSignal.timeout(12000),
  });
  const payload = await response.json().catch(() => ({})) as Record<string, unknown>;
  if (!response.ok) throw new Error(`X analytics request failed (${response.status}).`);

  const data = payload.data && typeof payload.data === "object" && !Array.isArray(payload.data)
    ? payload.data as Record<string, unknown>
    : {};
  const publicMetrics = data.public_metrics && typeof data.public_metrics === "object" && !Array.isArray(data.public_metrics)
    ? data.public_metrics as Record<string, unknown>
    : {};

  const baseMetrics = {
    impressions: count(publicMetrics.impression_count),
    reach: 0,
    likes: count(publicMetrics.like_count),
    comments: count(publicMetrics.reply_count),
    shares: count(publicMetrics.retweet_count) + count(publicMetrics.quote_count),
    saves: count(publicMetrics.bookmark_count),
    clicks: 0,
    videoViews: 0,
  };

  return {
    ...baseMetrics,
    engagementRate: engagementRate(baseMetrics),
    raw: { provider: "x", publicMetrics },
  };
}


function engagementRateByViews(metrics: {
  likes: number;
  comments: number;
  shares: number;
  saves: number;
  clicks: number;
  videoViews: number;
}) {
  if (!metrics.videoViews) return null;
  const engagement = metrics.likes + metrics.comments + metrics.shares + metrics.saves + metrics.clicks;
  return Math.round((engagement / metrics.videoViews) * 10000) / 100;
}

async function fetchTikTokMetrics(
  account: SocialAccount,
  providerPostId: string,
  token: string,
): Promise<NormalizedPostMetrics> {
  if (!normalizeSocialScopes(account.scopes).includes("video.list")) {
    throw new Error("TikTok analytics requires the video.list scope. Reconnect the TikTok account and approve video.list.");
  }

  const url = new URL("https://open.tiktokapis.com/v2/video/query/");
  url.searchParams.set("fields", "id,like_count,comment_count,share_count,view_count");
  const response = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ filters: { video_ids: [providerPostId] } }),
    cache: "no-store",
    signal: AbortSignal.timeout(12000),
  });
  const payload = await response.json().catch(() => ({})) as {
    error?: { code?: string; message?: string };
    data?: { videos?: Record<string, unknown>[] };
  };
  const errorCode = typeof payload?.error?.code === "string" ? payload.error.code : null;
  if (!response.ok || (errorCode && errorCode !== "ok")) {
    const message =
      typeof payload?.error?.message === "string" && payload.error.message.trim()
        ? payload.error.message.trim()
        : "TikTok video analytics request failed.";
    if (/scope|permission|authori[sz]/i.test(message) || errorCode === "scope_not_authorized") {
      throw new Error("TikTok analytics permission is required: " + message);
    }
    throw new Error("TikTok analytics request failed (" + response.status + "): " + message);
  }

  const videos = Array.isArray(payload?.data?.videos) ? payload.data.videos : [];
  const video = videos.find((item: Record<string, unknown>) => String(item?.id ?? "") === providerPostId) ?? videos[0];
  if (!video) throw new Error("TikTok video is unavailable or was deleted.");

  const baseMetrics = {
    impressions: 0,
    reach: 0,
    likes: count(video.like_count),
    comments: count(video.comment_count),
    shares: count(video.share_count),
    saves: 0,
    clicks: 0,
    videoViews: count(video.view_count),
  };

  return {
    ...baseMetrics,
    engagementRate: engagementRateByViews(baseMetrics),
    raw: {
      provider: "tiktok",
      video,
    },
  };
}

function normalizeLinkedInPostUrn(providerPostId: string) {
  const trimmed = providerPostId.trim();
  if (trimmed.startsWith("urn:li:ugcPost:") || trimmed.startsWith("urn:li:share:")) return trimmed;
  if (/^\d+$/.test(trimmed)) return "urn:li:share:" + trimmed;
  throw new Error("LinkedIn analytics cannot identify the published post URN.");
}

async function fetchLinkedInMetric(
  postUrn: string,
  token: string,
  queryType: "IMPRESSION" | "MEMBERS_REACHED" | "RESHARE" | "REACTION" | "COMMENT" | "POST_SAVE" | "LINK_CLICKS",
) {
  const entityType = postUrn.startsWith("urn:li:ugcPost:") ? "ugc" : "share";
  const entity = "(" + entityType + ":" + encodeURIComponent(postUrn) + ")";
  const url =
    "https://api.linkedin.com/rest/memberCreatorPostAnalytics" +
    "?q=entity" +
    "&entity=" + entity +
    "&queryType=" + encodeURIComponent(queryType) +
    "&aggregation=TOTAL";

  const response = await fetch(url, {
    headers: {
      Authorization: "Bearer " + token,
      "X-Restli-Protocol-Version": "2.0.0",
      "Linkedin-Version": LINKEDIN_VERSION,
      "Content-Type": "application/json",
    },
    cache: "no-store",
    signal: AbortSignal.timeout(12000),
  });
  const payload = await response.json().catch(() => ({})) as {
    message?: string;
    error_description?: string;
    elements?: Array<{ count?: unknown }>;
  };

  if (!response.ok) {
    const providerMessage =
      typeof payload?.message === "string" ? payload.message :
      typeof payload?.error_description === "string" ? payload.error_description :
      "LinkedIn member post analytics request failed.";
    if (response.status === 401 || response.status === 403 || /permission|scope|access|authori[sz]/i.test(providerMessage)) {
      throw new Error("LinkedIn analytics requires the r_member_postAnalytics permission: " + providerMessage);
    }
    throw new Error("LinkedIn analytics request failed (" + response.status + "): " + providerMessage);
  }

  const elements = Array.isArray(payload.elements) ? payload.elements : [];
  return {
    count: elements.reduce<number>((sum, element) => sum + count(element?.count), 0),
    payload,
  };
}

async function fetchLinkedInMetrics(
  account: SocialAccount,
  providerPostId: string,
  token: string,
): Promise<NormalizedPostMetrics> {
  if (!normalizeSocialScopes(account.scopes).includes("r_member_postAnalytics")) {
    throw new Error("LinkedIn analytics requires the r_member_postAnalytics permission. The connected account currently has publishing access only.");
  }

  const postUrn = normalizeLinkedInPostUrn(providerPostId);
  const metricTypes = [
    "IMPRESSION",
    "MEMBERS_REACHED",
    "RESHARE",
    "REACTION",
    "COMMENT",
    "POST_SAVE",
    "LINK_CLICKS",
  ] as const;

  const values = new Map<string, number>();
  const rawMetrics: Record<string, unknown> = {};

  const settled = await Promise.all(
    metricTypes.map(async (metricType) => ({
      metricType,
      result: await fetchLinkedInMetric(postUrn, token, metricType),
    })),
  );
  for (const { metricType, result } of settled) {
    values.set(metricType, result.count);
    rawMetrics[metricType] = result.payload;
  }

  const baseMetrics = {
    impressions: values.get("IMPRESSION") ?? 0,
    reach: values.get("MEMBERS_REACHED") ?? 0,
    likes: values.get("REACTION") ?? 0,
    comments: values.get("COMMENT") ?? 0,
    shares: values.get("RESHARE") ?? 0,
    saves: values.get("POST_SAVE") ?? 0,
    clicks: values.get("LINK_CLICKS") ?? 0,
    videoViews: 0,
  };

  return {
    ...baseMetrics,
    engagementRate: engagementRate(baseMetrics),
    raw: {
      provider: "linkedin",
      linkedinVersion: LINKEDIN_VERSION,
      postUrn,
      metrics: rawMetrics,
    },
  };
}

async function fetchBlueskyMetrics(providerPostId: string): Promise<NormalizedPostMetrics> {
  const url = new URL("https://public.api.bsky.app/xrpc/app.bsky.feed.getPosts");
  url.searchParams.append("uris", providerPostId);
  const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(10000) });
  const payload = await response.json().catch(() => ({})) as { posts?: Array<Record<string, unknown>> };
  if (!response.ok) {
    throw new Error(`Bluesky analytics request failed (${response.status}).`);
  }
  if (!Array.isArray(payload.posts) || !payload.posts[0]) {
    throw new Error("Bluesky post is unavailable or was deleted.");
  }
  const post = payload.posts[0];

  const baseMetrics = {
    impressions: 0,
    reach: 0,
    likes: count(post.likeCount),
    comments: count(post.replyCount),
    shares: count(post.repostCount) + count(post.quoteCount),
    saves: 0,
    clicks: 0,
    videoViews: 0,
  };

  return {
    ...baseMetrics,
    engagementRate: null,
    raw: {
      provider: "bluesky",
      likeCount: post.likeCount ?? 0,
      replyCount: post.replyCount ?? 0,
      repostCount: post.repostCount ?? 0,
      quoteCount: post.quoteCount ?? 0,
    },
  };
}

async function fetchProviderMetrics(account: SocialAccount, providerPostId: string): Promise<NormalizedPostMetrics> {
  if (account.platform === "bluesky") {
    return fetchBlueskyMetrics(providerPostId);
  }

  const token = await getValidSocialAccessToken(account);
  if (account.platform === "facebook") return fetchFacebookMetrics(account, providerPostId, token);
  if (account.platform === "instagram") return fetchInstagramMetrics(account, providerPostId, token);
  if (account.platform === "x") return fetchXMetrics(providerPostId, token);
  if (account.platform === "tiktok") return fetchTikTokMetrics(account, providerPostId, token);
  if (account.platform === "linkedin") return fetchLinkedInMetrics(account, providerPostId, token);

  throw new Error(`Performance sync is not yet supported for ${account.platform}.`);
}

export async function syncSocialPostPerformance(input: {
  brandIds?: string[];
  socialAccountId?: string;
  targetId?: string;
  limit?: number;
}) {
  const admin = createAdminClient();
  const limit = Math.min(Math.max(Number(input.limit ?? 40), 1), 100);
  const candidateLimit = input.targetId || input.socialAccountId
    ? limit
    : Math.min(Math.max(limit * 5, 60), 300);

  let query = admin
    .from("content_targets")
    .select("id,content_id,social_account_id,provider_post_id,published_at")
    .eq("status", "published")
    .not("provider_post_id", "is", null)
    .order("published_at", { ascending: false })
    .limit(candidateLimit);

  if (input.targetId) query = query.eq("id", input.targetId);
  if (input.socialAccountId) query = query.eq("social_account_id", input.socialAccountId);

  const { data: rawTargets, error: targetError } = await query;
  if (targetError) throw new Error(targetError.message);

  const targets = (rawTargets ?? [])
    .filter((target): target is ContentTarget => typeof target.provider_post_id === "string" && target.provider_post_id.length > 0);

  if (!targets.length) {
    return { attempted: 0, synced: 0, failed: 0, unsupported: 0, results: [] };
  }

  const accountIds = [...new Set(targets.map((target) => target.social_account_id))];
  const contentIds = [...new Set(targets.map((target) => target.content_id))];

  const [{ data: accounts, error: accountError }, { data: content, error: contentError }] = await Promise.all([
    admin
      .from("social_accounts")
      .select("id,brand_id,platform,provider_account_id,access_token_encrypted,refresh_token_encrypted,token_expires_at,refresh_token_expires_at,metadata,scopes,status")
      .in("id", accountIds),
    admin
      .from("content_items")
      .select("id,brand_id,title,created_by,platform,format,objective")
      .in("id", contentIds),
  ]);

  if (accountError) throw new Error(accountError.message);
  if (contentError) throw new Error(contentError.message);

  const accountById = new Map((accounts ?? []).map((account) => [account.id, account as SocialAccount]));
  const contentById = new Map((content ?? []).map((item) => [item.id, item]));
  const allowedBrands = Array.isArray(input.brandIds) && input.brandIds.length ? new Set(input.brandIds) : null;
  const metricDate = new Date().toISOString().slice(0, 10);

  const providerPostIds = [...new Set(targets.map((target) => target.provider_post_id))];
  const { data: existingMetrics, error: existingMetricsError } = accountIds.length && providerPostIds.length
    ? await admin
        .from("social_post_metrics")
        .select("social_account_id,provider_post_id,updated_at")
        .in("social_account_id", accountIds)
        .in("provider_post_id", providerPostIds)
        .order("updated_at", { ascending: false })
    : { data: [], error: null };
  if (existingMetricsError) throw new Error(existingMetricsError.message);

  const lastSyncByPost = new Map<string, number>();
  for (const row of existingMetrics ?? []) {
    const key = `${row.social_account_id}:${row.provider_post_id}`;
    if (!lastSyncByPost.has(key)) {
      lastSyncByPost.set(key, new Date(row.updated_at).getTime());
    }
  }

  const selectedTargets = [...targets]
    .filter((target) => {
      const contentItem = contentById.get(target.content_id);
      return Boolean(contentItem) && (!allowedBrands || allowedBrands.has(contentItem!.brand_id));
    })
    .sort((a, b) => {
      const aSynced = lastSyncByPost.get(`${a.social_account_id}:${a.provider_post_id}`) ?? 0;
      const bSynced = lastSyncByPost.get(`${b.social_account_id}:${b.provider_post_id}`) ?? 0;
      if (aSynced !== bSynced) return aSynced - bSynced;
      const aPublished = a.published_at ? new Date(a.published_at).getTime() : 0;
      const bPublished = b.published_at ? new Date(b.published_at).getTime() : 0;
      return bPublished - aPublished;
    })
    .slice(0, limit);

  const results: Array<{
    targetId: string;
    platform: string | null;
    status: "synced" | "failed" | "unsupported" | "unavailable" | "skipped";
    error?: string;
  }> = [];
  const accountHealth = new Map<string, {
    successes: number;
    permissionErrors: string[];
    errors: string[];
    unsupported: boolean;
  }>();

  const healthFor = (accountId: string) => {
    const current = accountHealth.get(accountId) ?? { successes: 0, permissionErrors: [], errors: [], unsupported: false };
    accountHealth.set(accountId, current);
    return current;
  };

  const startedAtMs = Date.now();
  const SYNC_BUDGET_MS = 40_000;
  for (const target of selectedTargets) {
    if (Date.now() - startedAtMs > SYNC_BUDGET_MS) {
      results.push({ targetId: target.id, platform: accountById.get(target.social_account_id)?.platform ?? null, status: "skipped", error: "Deferred to keep worker within execution budget." });
      continue;
    }
    const account = accountById.get(target.social_account_id);
    const contentItem = contentById.get(target.content_id);

    if (!account || !contentItem || (allowedBrands && !allowedBrands.has(contentItem.brand_id))) {
      results.push({ targetId: target.id, platform: account?.platform ?? null, status: "skipped" });
      continue;
    }

    if (account.status !== "connected") {
      await resolveOperationalEvent("analytics-target:" + target.id);
      results.push({
        targetId: target.id,
        platform: account.platform,
        status: "skipped",
        error: "Analytics sync skipped because the social account is " + account.status + ".",
      });
      continue;
    }

    if (!["facebook", "instagram", "x", "bluesky", "tiktok", "linkedin"].includes(account.platform)) {
      const message = `Performance sync is not yet supported for ${account.platform}.`;
      healthFor(account.id).unsupported = true;
      await resolveOperationalEvent("analytics-target:" + target.id);
      results.push({
        targetId: target.id,
        platform: account.platform,
        status: "unsupported",
        error: message,
      });
      continue;
    }

    if (account.platform === "linkedin" && !LINKEDIN_POST_ANALYTICS_ENABLED) {
      healthFor(account.id).unsupported = true;
      await resolveOperationalEvent("analytics-target:" + target.id);
      results.push({
        targetId: target.id,
        platform: account.platform,
        status: "unsupported",
        error: LINKEDIN_ANALYTICS_DISABLED_MESSAGE,
      });
      continue;
    }

    try {
      const metrics = await fetchProviderMetrics(account, target.provider_post_id);
      const { error } = await admin
        .from("social_post_metrics")
        .upsert({
          social_account_id: account.id,
          content_target_id: target.id,
          provider_post_id: target.provider_post_id,
          metric_date: metricDate,
          impressions: metrics.impressions,
          reach: metrics.reach,
          likes: metrics.likes,
          comments: metrics.comments,
          shares: metrics.shares,
          saves: metrics.saves,
          clicks: metrics.clicks,
          video_views: metrics.videoViews,
          engagement_rate: metrics.engagementRate,
          raw: metrics.raw,
          updated_at: new Date().toISOString(),
        }, { onConflict: "social_account_id,provider_post_id,metric_date" });
      if (error) throw new Error(error.message);

      try {
        const { data: existingLearningEvent, error: learningLookupError } = await admin
          .from("brandmind_learning_events")
          .select("id")
          .eq("content_item_id", contentItem.id)
          .eq("event_type", "performance_observed")
          .contains("metadata", {
            contentTargetId: target.id,
            metricDate,
          })
          .limit(1)
          .maybeSingle();

        if (learningLookupError) throw new Error(learningLookupError.message);

        if (!existingLearningEvent) {
          const { error: learningInsertError } = await admin
            .from("brandmind_learning_events")
            .insert({
              brand_id: contentItem.brand_id,
              content_item_id: contentItem.id,
              created_by: contentItem.created_by,
              event_type: "performance_observed",
              event_source: "analytics",
              feedback_text: null,
              metadata: {
                platform: account.platform,
                objective: contentItem.objective ?? null,
                format: contentItem.format ?? null,
                contentTargetId: target.id,
                socialAccountId: account.id,
                metricDate,
                impressions: metrics.impressions,
                reach: metrics.reach,
                likes: metrics.likes,
                comments: metrics.comments,
                shares: metrics.shares,
                saves: metrics.saves,
                clicks: metrics.clicks,
                videoViews: metrics.videoViews,
                engagementRate: metrics.engagementRate,
              },
            });
          if (learningInsertError) throw new Error(learningInsertError.message);
        }
      } catch {
        // Learning signals are non-blocking. Provider metrics remain valid even
        // if the learning pipeline is temporarily unavailable.
      }

      await resolveOperationalEvent("analytics-target:" + target.id);
      healthFor(account.id).successes += 1;
      results.push({ targetId: target.id, platform: account.platform, status: "synced" });
    } catch (error) {
      const message = error instanceof Error ? error.message.slice(0, 500) : "Performance sync failed.";
      let classification: "permission_required" | "unavailable" | "error" = classifyAnalyticsError(message);
      const facebookClassification = await disambiguateFacebookObjectError(account, message);
      if (facebookClassification) classification = facebookClassification;
      const health = healthFor(account.id);
      if (classification === "permission_required") {
        health.permissionErrors.push(message);
      } else if (classification === "error") {
        health.errors.push(message);
      }

      if (classification === "unavailable") {
        await resolveOperationalEvent("analytics-target:" + target.id);
      } else {
        await recordOperationalEvent({
          dedupeKey: "analytics-target:" + target.id,
          category: "analytics",
          severity: classification === "permission_required" ? "warning" : "error",
          source: "social-performance-sync",
          summary: classification === "permission_required"
            ? "Provider analytics permission is required for this published post."
            : message,
          brandId: contentItem.brand_id,
          contentId: contentItem.id,
          contentTargetId: target.id,
          socialAccountId: account.id,
          details: {
            platform: account.platform,
            providerPostId: target.provider_post_id,
            classification,
            providerMessage: message,
            recommendedAction: classification === "permission_required"
              ? "Review the Meta app permission/review configuration and reconnect only if the provider grant is incomplete."
              : "Review the provider response and retry the performance sync.",
          },
        });
      }

      results.push({
        targetId: target.id,
        platform: account.platform,
        status: classification === "unavailable" ? "unavailable" : "failed",
        error: message,
      });
    }
  }

  for (const [accountId, health] of accountHealth) {
    const account = accountById.get(accountId);
    if (!account) continue;
    try {
      if (health.successes > 0) {
        await saveAnalyticsHealth(account, { status: "ready", successful: true });
      } else if (health.permissionErrors.length > 0) {
        await saveAnalyticsHealth(account, { status: "permission_required", message: health.permissionErrors[0] });
      } else if (health.unsupported) {
        await saveAnalyticsHealth(account, {
          status: "unsupported",
          message: account.platform === "linkedin" && !LINKEDIN_POST_ANALYTICS_ENABLED
            ? LINKEDIN_ANALYTICS_DISABLED_MESSAGE
            : `Performance sync is not yet supported for ${account.platform}.`,
        });
      } else if (health.errors.length > 0) {
        await saveAnalyticsHealth(account, { status: "error", message: health.errors[0] });
      }
    } catch {
      // Analytics health metadata is diagnostic only. A metadata write failure
      // must not turn a successful provider sync into a failed metrics sync.
    }
  }

  return {
    attempted: results.length,
    candidatesScanned: targets.length,
    synced: results.filter((result) => result.status === "synced").length,
    failed: results.filter((result) => result.status === "failed").length,
    unsupported: results.filter((result) => result.status === "unsupported").length,
    unavailable: results.filter((result) => result.status === "unavailable").length,
    skipped: results.filter((result) => result.status === "skipped").length,
    results,
  };
}

export async function getLatestSocialPerformance(input: {
  brandIds: string[];
  days?: number;
}) {
  const admin = createAdminClient();
  const brandIds = [...new Set(input.brandIds.filter(Boolean))];
  if (!brandIds.length) {
    return {
      totals: { impressions: 0, reach: 0, likes: 0, comments: 0, shares: 0, saves: 0, clicks: 0, videoViews: 0 },
      engagementRate: null,
      postsWithMetrics: 0,
      lastSyncedAt: null,
      latest: [],
    };
  }

  const { data: accounts, error: accountError } = await admin
    .from("social_accounts")
    .select("id,brand_id,platform,account_name,username,metadata")
    .in("brand_id", brandIds);
  if (accountError) throw new Error(accountError.message);
  const activeAccounts = (accounts ?? []).filter((account) =>
    !((account.metadata as Record<string, unknown> | null)?.brandmindArchived === true)
  );
  const accountIds = activeAccounts.map((account) => account.id);
  if (!accountIds.length) {
    return {
      totals: { impressions: 0, reach: 0, likes: 0, comments: 0, shares: 0, saves: 0, clicks: 0, videoViews: 0 },
      engagementRate: null,
      postsWithMetrics: 0,
      lastSyncedAt: null,
      latest: [],
    };
  }

  const days = Math.min(Math.max(Number(input.days ?? 90), 1), 365);
  const since = new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
  const { data: rows, error } = await admin
    .from("social_post_metrics")
    .select("id,social_account_id,content_target_id,provider_post_id,metric_date,impressions,reach,likes,comments,shares,saves,clicks,video_views,engagement_rate,updated_at")
    .in("social_account_id", accountIds)
    .gte("metric_date", since)
    .order("metric_date", { ascending: false })
    .order("updated_at", { ascending: false });
  if (error) throw new Error(error.message);

  const latestByPost = new Map<string, Record<string, unknown>>();
  for (const row of rows ?? []) {
    const key = `${row.social_account_id}:${row.provider_post_id}`;
    if (!latestByPost.has(key)) latestByPost.set(key, row as Record<string, unknown>);
  }

  const latest = [...latestByPost.values()];
  const totals = latest.reduce<{ impressions: number; reach: number; likes: number; comments: number; shares: number; saves: number; clicks: number; videoViews: number }>((acc, row) => {
    acc.impressions += count(row.impressions);
    acc.reach += count(row.reach);
    acc.likes += count(row.likes);
    acc.comments += count(row.comments);
    acc.shares += count(row.shares);
    acc.saves += count(row.saves);
    acc.clicks += count(row.clicks);
    acc.videoViews += count(row.video_views);
    return acc;
  }, { impressions: 0, reach: 0, likes: 0, comments: 0, shares: 0, saves: 0, clicks: 0, videoViews: 0 });

  const engagements = totals.likes + totals.comments + totals.shares + totals.saves + totals.clicks;
  const denominator = totals.reach || totals.impressions;
  const aggregateEngagementRate = denominator ? Math.round((engagements / denominator) * 10000) / 100 : null;
  const lastSyncedAt = latest
    .map((row) => typeof row.updated_at === "string" ? row.updated_at : null)
    .filter((value): value is string => Boolean(value))
    .sort()
    .at(-1) ?? null;

  return {
    totals,
    engagementRate: aggregateEngagementRate,
    postsWithMetrics: latest.length,
    lastSyncedAt,
    latest,
  };
}


export async function getSocialAnalyticsHealth(input: { brandIds: string[] }) {
  const admin = createAdminClient();
  const brandIds = [...new Set(input.brandIds.filter(Boolean))];
  if (!brandIds.length) return { summary: { ready: 0, permissionRequired: 0, error: 0, unsupported: 0, unchecked: 0 }, accounts: [] };

  const { data: accounts, error } = await admin
    .from("social_accounts")
    .select("id,brand_id,platform,account_name,username,status,scopes,metadata,updated_at")
    .in("brand_id", brandIds)
    .eq("status", "connected")
    .order("created_at", { ascending: true });
  if (error) throw new Error(error.message);

  const activeAccounts = (accounts ?? []).filter((account) =>
    !((account.metadata as Record<string, unknown> | null)?.brandmindArchived === true)
  );
  const accountIds = activeAccounts.map((account) => account.id);
  const { data: metricRows, error: metricError } = accountIds.length
    ? await admin
        .from("social_post_metrics")
        .select("social_account_id,updated_at")
        .in("social_account_id", accountIds)
        .order("updated_at", { ascending: false })
    : { data: [], error: null };
  if (metricError) throw new Error(metricError.message);

  const lastMetricByAccount = new Map<string, string>();
  for (const row of metricRows ?? []) {
    if (!lastMetricByAccount.has(row.social_account_id)) lastMetricByAccount.set(row.social_account_id, row.updated_at);
  }

  const normalized = activeAccounts.map((account) => {
    const metadata = account.metadata && typeof account.metadata === "object" && !Array.isArray(account.metadata)
      ? account.metadata as Record<string, unknown>
      : {};
    const rawHealth = metadata.analyticsHealth && typeof metadata.analyticsHealth === "object" && !Array.isArray(metadata.analyticsHealth)
      ? metadata.analyticsHealth as Record<string, unknown>
      : null;
    const healthStatus = rawHealth?.status;
    const permissions = inferAnalyticsPermissionState(account.platform, account.scopes, {
      linkedinPostAnalyticsEnabled: LINKEDIN_POST_ANALYTICS_ENABLED,
    });
    const status: AnalyticsHealthStatus | "unchecked" =
      permissions.status === "permission_required" || permissions.status === "unsupported" ? permissions.status
      : healthStatus === "ready" || healthStatus === "permission_required" || healthStatus === "error" || healthStatus === "unsupported"
        ? healthStatus
        : "unchecked";
    return {
      id: account.id,
      brandId: account.brand_id,
      platform: account.platform,
      accountName: account.account_name,
      username: account.username,
      connectionStatus: account.status,
      scopes: Array.isArray(account.scopes) ? account.scopes : [],
      analyticsStatus: status,
      lastCheckedAt: typeof rawHealth?.lastCheckedAt === "string" ? rawHealth.lastCheckedAt : null,
      lastSuccessfulSyncAt: typeof rawHealth?.lastSuccessfulSyncAt === "string" ? rawHealth.lastSuccessfulSyncAt : lastMetricByAccount.get(account.id) ?? null,
      message: permissions.message ?? (typeof rawHealth?.message === "string" ? rawHealth.message : null),
    };
  });

  return {
    summary: {
      ready: normalized.filter((account) => account.analyticsStatus === "ready").length,
      permissionRequired: normalized.filter((account) => account.analyticsStatus === "permission_required").length,
      error: normalized.filter((account) => account.analyticsStatus === "error").length,
      unsupported: normalized.filter((account) => account.analyticsStatus === "unsupported").length,
      unchecked: normalized.filter((account) => account.analyticsStatus === "unchecked").length,
    },
    accounts: normalized,
  };
}


export async function getTopContentPerformance(input: {
  brandIds: string[];
  days?: number;
  limit?: number;
}) {
  const admin = createAdminClient();
  const brandIds = [...new Set(input.brandIds.filter(Boolean))];
  const days = Math.min(Math.max(Number(input.days ?? 90), 1), 365);
  const limit = Math.min(Math.max(Number(input.limit ?? 10), 1), 30);
  if (!brandIds.length) {
    return { periodDays: days, measuredPosts: 0, topByEngagements: [], topByReach: [], topByVideoViews: [] };
  }

  const { data: accounts, error: accountError } = await admin
    .from("social_accounts")
    .select("id,brand_id,platform,account_name,username,metadata")
    .in("brand_id", brandIds);
  if (accountError) throw new Error(accountError.message);
  const activeAccounts = (accounts ?? []).filter((account) =>
    !((account.metadata as Record<string, unknown> | null)?.brandmindArchived === true)
  );
  const accountIds = activeAccounts.map((account) => account.id);
  if (!accountIds.length) {
    return { periodDays: days, measuredPosts: 0, topByEngagements: [], topByReach: [], topByVideoViews: [] };
  }

  const since = new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
  const { data: metricRows, error: metricError } = await admin
    .from("social_post_metrics")
    .select("social_account_id,content_target_id,provider_post_id,metric_date,impressions,reach,likes,comments,shares,saves,clicks,video_views,engagement_rate,updated_at")
    .in("social_account_id", accountIds)
    .gte("metric_date", since)
    .order("metric_date", { ascending: false })
    .order("updated_at", { ascending: false });
  if (metricError) throw new Error(metricError.message);

  const latestByPost = new Map<string, Record<string, unknown>>();
  for (const row of metricRows ?? []) {
    const key = `${row.social_account_id}:${row.provider_post_id}`;
    if (!latestByPost.has(key)) latestByPost.set(key, row as Record<string, unknown>);
  }

  const latest = [...latestByPost.values()].filter((row) => typeof row.content_target_id === "string");
  const targetIds = latest.map((row) => row.content_target_id as string);
  if (!targetIds.length) {
    return { periodDays: days, measuredPosts: 0, topByEngagements: [], topByReach: [], topByVideoViews: [] };
  }

  const { data: targets, error: targetError } = await admin
    .from("content_targets")
    .select("id,content_id,social_account_id,provider_post_id,published_at")
    .in("id", targetIds);
  if (targetError) throw new Error(targetError.message);
  const targetById = new Map((targets ?? []).map((target) => [target.id, target]));
  const contentIds = [...new Set((targets ?? []).map((target) => target.content_id))];

  const { data: content, error: contentError } = contentIds.length
    ? await admin
        .from("content_items")
        .select("id,brand_id,title,caption,hashtags,platform,format,objective,published_at,media_urls")
        .in("id", contentIds)
    : { data: [], error: null };
  if (contentError) throw new Error(contentError.message);

  const contentById = new Map((content ?? []).map((item) => [item.id, item]));
  const accountById = new Map(activeAccounts.map((account) => [account.id, account]));

  const rows = latest.flatMap((metric) => {
    const target = targetById.get(metric.content_target_id as string);
    if (!target) return [];
    const item = contentById.get(target.content_id);
    const account = accountById.get(target.social_account_id);
    if (!item || !account || !brandIds.includes(item.brand_id)) return [];

    const likes = count(metric.likes);
    const comments = count(metric.comments);
    const shares = count(metric.shares);
    const saves = count(metric.saves);
    const clicks = count(metric.clicks);
    const engagements = likes + comments + shares + saves + clicks;
    const reach = count(metric.reach);
    const impressions = count(metric.impressions);
    const videoViews = count(metric.video_views);
    const rate = typeof metric.engagement_rate === "number"
      ? metric.engagement_rate
      : typeof metric.engagement_rate === "string" && Number.isFinite(Number(metric.engagement_rate))
        ? Number(metric.engagement_rate)
        : null;

    return [{
      contentId: item.id,
      targetId: target.id,
      brandId: item.brand_id,
      title: item.title,
      caption: item.caption,
      hashtags: Array.isArray(item.hashtags) ? item.hashtags : [],
      objective: item.objective,
      format: item.format,
      contentPlatform: item.platform,
      destinationPlatform: account.platform,
      accountName: account.account_name,
      username: account.username,
      publishedAt: target.published_at ?? item.published_at,
      metrics: {
        impressions,
        reach,
        likes,
        comments,
        shares,
        saves,
        clicks,
        videoViews,
        engagements,
        engagementRate: rate,
      },
    }];
  });

  const topByEngagements = [...rows]
    .sort((a, b) => b.metrics.engagements - a.metrics.engagements || b.metrics.reach - a.metrics.reach)
    .slice(0, limit);
  const topByReach = [...rows]
    .filter((row) => row.metrics.reach > 0)
    .sort((a, b) => b.metrics.reach - a.metrics.reach || b.metrics.engagements - a.metrics.engagements)
    .slice(0, limit);
  const topByVideoViews = [...rows]
    .filter((row) => row.metrics.videoViews > 0)
    .sort((a, b) => b.metrics.videoViews - a.metrics.videoViews)
    .slice(0, limit);

  return {
    periodDays: days,
    measuredPosts: rows.length,
    topByEngagements,
    topByReach,
    topByVideoViews,
  };
}
