import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireVerifiedStepUp } from "@/lib/auth/require-step-up";
import { canUserPublishForBrand } from "@/lib/publishing/publish-now-authorization";
import { validatePublishingPreflight } from "@/lib/social/publishing-preflight";
import { inspectMediaForPlatform } from "@/lib/media/media-readiness";
import { getPublishingAuthorizationHealth } from "@/lib/publishing/recovery-guidance";
import { checkWorkspacePublicationAllowance } from "@/lib/billing/entitlements";
import { DEFAULT_QUEUE_CONFIG, computeNextOpenSlot, computeUpcomingSlots } from "@/lib/publishing/queue-slots";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const LOCKED_SCHEDULE_STATUSES = new Set(["published", "partial", "publishing", "failed", "needs_review", "archived"]);

type NewContentPayload = {
  brandId?: string;
  title?: string;
  caption?: string;
  hashtags?: unknown[];
  platform?: string;
  format?: string;
  objective?: string | null;
  sourceContent?: string | null;
  sourceUrl?: string | null;
  rationale?: string | null;
  mediaUrls?: unknown[];
  arstarIdeaId?: string | null;
};

function mapAtomicQueueError(message: string, code?: string): { status: number; body: Record<string, unknown> } {
  if (/PERMISSION_DENIED/i.test(message) || code === "42501") {
    return { status: 403, body: { error: "Only workspace owners and administrators can schedule or queue posts.", code: "PERMISSION_DENIED" } };
  }
  if (/EXPLICIT_DESTINATIONS_REQUIRED|BRAND_MISMATCH|INVALID_/i.test(message)) {
    return { status: 400, body: { error: message.replace(/^[A-Z_]+:\s*/, "") } };
  }
  if (/BRAND_NOT_FOUND|CONTENT_NOT_FOUND|ACCOUNT_NOT_FOUND/i.test(message) || code === "P0002") {
    return { status: 404, body: { error: message.replace(/^[A-Z_]+:\s*/, "") } };
  }
  if (/PUBLICATION_LIMIT_REACHED/i.test(message)) {
    return { status: 429, body: { error: message.replace(/^[A-Z_]+:\s*/, ""), code: "PUBLICATION_LIMIT_REACHED" } };
  }
  if (/BRAND_ARCHIVED|ACCOUNT_INACTIVE|ACCOUNT_EXPIRED|CONTENT_HISTORY_LOCKED|CONTENT_ALREADY_QUEUED|QUEUE_SLOTS_EXHAUSTED/i.test(message)) {
    return { status: 409, body: { error: message.replace(/^[A-Z_]+:\s*/, "") } };
  }
  return { status: 500, body: { error: message || "Could not add post to publishing queue." } };
}

export async function POST(request: Request) {
  try {
    if (
      request.headers.get("origin") !== new URL(request.url).origin ||
      request.headers.get("sec-fetch-site") === "cross-site"
    ) {
      return NextResponse.json({ error: "Invalid origin." }, { status: 403 });
    }

    const supabase = await createClient();
    const { data: claims, error: authError } = await supabase.auth.getClaims();
    const userId = claims?.claims?.sub;
    if (authError || !userId) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }

    if (!(await requireVerifiedStepUp())) {
      return NextResponse.json(
        { error: "Complete two-factor verification before scheduling.", code: "MFA_STEP_UP_REQUIRED" },
        { status: 403 },
      );
    }

    const body = (await request.json().catch(() => null)) as {
      contentId?: string;
      newContent?: NewContentPayload;
      socialAccountIds?: unknown[];
      evergreenRepeat?: boolean;
      evergreenEnabled?: boolean;
      evergreenCycles?: number;
      evergreenRepeatDays?: number;
    } | null;

    const contentId = typeof body?.contentId === "string" ? body.contentId.trim() : "";
    const newContent = body?.newContent && typeof body.newContent === "object" && !Array.isArray(body.newContent)
      ? body.newContent
      : null;

    if (!contentId && !newContent) {
      return NextResponse.json({ error: "contentId or newContent is required." }, { status: 400 });
    }
    if (contentId && !UUID.test(contentId)) {
      return NextResponse.json({ error: "Invalid contentId." }, { status: 400 });
    }

    const explicitAccountIds = Array.isArray(body?.socialAccountIds)
      ? [...new Set(body.socialAccountIds.filter((v): v is string => typeof v === "string" && UUID.test(v.trim())).map((v) => v.trim()))]
      : [];

    if (!explicitAccountIds.length) {
      return NextResponse.json(
        { error: "Select at least one connected social account destination before adding to the queue.", code: "EXPLICIT_DESTINATIONS_REQUIRED" },
        { status: 400 },
      );
    }

    let brandId = "";
    let workspaceId = "";
    let brandStatus = "";
    let workspaceOwnerId: string | null = null;
    let caption = "";
    let mediaUrls: string[] = [];
    let rpcNewContent: Record<string, unknown> | null = null;

    if (contentId) {
      const { data: content, error: contentLookupError } = await supabase
        .from("content_items")
        .select("id,brand_id,status,caption,media_urls,brands!inner(workspace_id,status,workspaces!inner(owner_id))")
        .eq("id", contentId)
        .maybeSingle();

      if (contentLookupError) throw new Error(contentLookupError.message);
      if (!content) {
        return NextResponse.json({ error: "Content not found or access denied." }, { status: 404 });
      }
      if (LOCKED_SCHEDULE_STATUSES.has(content.status)) {
        return NextResponse.json(
          { error: "Published, processing, or historical content cannot be queued directly. Duplicate it to create a new draft.", code: "CONTENT_HISTORY_LOCKED" },
          { status: 409 },
        );
      }

      const joinedBrand = Array.isArray(content.brands) ? content.brands[0] : content.brands;
      const joinedWs = joinedBrand && typeof joinedBrand === "object"
        ? (Array.isArray((joinedBrand as { workspaces?: unknown }).workspaces)
            ? (joinedBrand as { workspaces: Array<{ owner_id?: string }> }).workspaces[0]
            : (joinedBrand as { workspaces?: { owner_id?: string } }).workspaces)
        : null;

      brandId = content.brand_id;
      workspaceId = (joinedBrand as { workspace_id?: string })?.workspace_id ?? "";
      brandStatus = (joinedBrand as { status?: string })?.status ?? "";
      workspaceOwnerId = joinedWs?.owner_id ?? null;
      caption = content.caption ?? "";
      mediaUrls = Array.isArray(content.media_urls)
        ? content.media_urls.filter((v): v is string => typeof v === "string")
        : [];
    } else if (newContent) {
      const candidateBrandId = typeof newContent.brandId === "string" ? newContent.brandId.trim() : "";
      const title = typeof newContent.title === "string" ? newContent.title.trim() : "";
      if (!UUID.test(candidateBrandId) || !title) {
        return NextResponse.json({ error: "brandId and title are required to queue a new post." }, { status: 400 });
      }

      const { data: brand, error: brandErr } = await supabase
        .from("brands")
        .select("id,workspace_id,status,workspaces!inner(owner_id)")
        .eq("id", candidateBrandId)
        .maybeSingle();

      if (brandErr) throw new Error(brandErr.message);
      if (!brand) {
        return NextResponse.json({ error: "Brand not found or access denied." }, { status: 404 });
      }

      const joinedWs = Array.isArray(brand.workspaces) ? brand.workspaces[0] : brand.workspaces;
      brandId = brand.id;
      workspaceId = brand.workspace_id;
      brandStatus = brand.status;
      workspaceOwnerId = joinedWs && typeof joinedWs === "object" ? (joinedWs as { owner_id?: string }).owner_id ?? null : null;
      caption = typeof newContent.caption === "string" ? newContent.caption : "";
      mediaUrls = Array.isArray(newContent.mediaUrls)
        ? newContent.mediaUrls.filter((v): v is string => typeof v === "string")
        : [];
      const hashtags = Array.isArray(newContent.hashtags)
        ? newContent.hashtags.filter((v): v is string => typeof v === "string")
        : [];
      rpcNewContent = {
        title,
        caption,
        hashtags,
        platform: typeof newContent.platform === "string" && newContent.platform.trim() ? newContent.platform.trim() : "multi-platform",
        format: typeof newContent.format === "string" && newContent.format.trim() ? newContent.format.trim() : "social-post",
        objective: typeof newContent.objective === "string" ? newContent.objective : null,
        sourceContent: typeof newContent.sourceContent === "string" ? newContent.sourceContent : null,
        sourceUrl: typeof newContent.sourceUrl === "string" ? newContent.sourceUrl : null,
        rationale: typeof newContent.rationale === "string" ? newContent.rationale : null,
        mediaUrls,
        arstarIdeaId: typeof newContent.arstarIdeaId === "string" && UUID.test(newContent.arstarIdeaId) ? newContent.arstarIdeaId : null,
      };
    }

    if (brandStatus === "archived") {
      return NextResponse.json({ error: "Restore this archived brand before queueing posts." }, { status: 409 });
    }
    if (!workspaceId) {
      return NextResponse.json({ error: "Workspace allowance could not be verified for this brand." }, { status: 503 });
    }

    const { data: membership } = await supabase
      .from("workspace_members")
      .select("role")
      .eq("workspace_id", workspaceId)
      .eq("user_id", userId)
      .maybeSingle();

    if (!canUserPublishForBrand({ userId, workspaceOwnerId, memberRole: membership?.role })) {
      return NextResponse.json(
        { error: "Only workspace owners and administrators can queue posts for publishing.", code: "PERMISSION_DENIED" },
        { status: 403 },
      );
    }

    const [{ data: queueRow }, { data: selectedAccounts, error: accountsError }, { data: queuedTargets }] = await Promise.all([
      supabase
        .from("arstar_brand_publishing_queues")
        .select("*")
        .eq("brand_id", brandId)
        .maybeSingle(),
      supabase
        .from("social_accounts")
        .select("id,brand_id,status,platform,account_name,username,token_expires_at,refresh_token_encrypted,refresh_token_expires_at,metadata")
        .eq("brand_id", brandId)
        .in("id", explicitAccountIds),
      supabase
        .from("content_targets")
        .select("scheduled_at, content_items!inner(brand_id)")
        .eq("content_items.brand_id", brandId)
        .eq("status", "queued")
        .not("scheduled_at", "is", null)
        .limit(200),
    ]);

    if (accountsError) throw new Error(accountsError.message);
    if (!selectedAccounts || selectedAccounts.length !== explicitAccountIds.length) {
      return NextResponse.json(
        { error: "One or more selected social accounts were not found or belong to another brand." },
        { status: 404 },
      );
    }

    const archivedAccount = selectedAccounts.find((account) => Boolean(
      account.metadata &&
      typeof account.metadata === "object" &&
      !Array.isArray(account.metadata) &&
      (account.metadata as Record<string, unknown>).brandmindArchived === true,
    ));
    if (archivedAccount) {
      const label = archivedAccount.account_name || archivedAccount.username || archivedAccount.platform;
      return NextResponse.json({ error: `${label} is archived. Choose an active connected social account.` }, { status: 409 });
    }

    const unusable = selectedAccounts.find((account) => !getPublishingAuthorizationHealth({
      accountStatus: account.status,
      tokenExpiresAt: account.token_expires_at,
      hasRefreshToken: Boolean(account.refresh_token_encrypted),
      refreshTokenExpiresAt: account.refresh_token_expires_at,
    }).usable);
    if (unusable) {
      const label = unusable.account_name || unusable.username || unusable.platform;
      return NextResponse.json(
        { error: `Reconnect ${label} before queueing. Its authorization is no longer usable.` },
        { status: 409 },
      );
    }

    for (const account of selectedAccounts) {
      const validation = validatePublishingPreflight({
        platform: account.platform,
        caption,
        mediaUrls,
      });
      if (!validation.valid) {
        return NextResponse.json(
          { error: validation.message, code: validation.code, platform: account.platform },
          { status: 400 },
        );
      }
    }

    for (const platform of new Set(selectedAccounts.map((a) => a.platform))) {
      const readiness = await inspectMediaForPlatform({ platform, mediaUrls });
      const blocked = readiness.items.find((item) => item.status === "blocked");
      if (blocked) {
        return NextResponse.json(
          { error: blocked.message, code: blocked.code, platform },
          { status: 400 },
        );
      }
    }

    const existingScheduledIsos = (queuedTargets ?? []).map((t) => t.scheduled_at);
    const queueConfig = {
      timezone: queueRow?.timezone ?? DEFAULT_QUEUE_CONFIG.timezone,
      slotDays: Array.isArray(queueRow?.slot_days) ? queueRow.slot_days : DEFAULT_QUEUE_CONFIG.slotDays,
      slotTimes: Array.isArray(queueRow?.slot_times) ? queueRow.slot_times : DEFAULT_QUEUE_CONFIG.slotTimes,
    };

    const candidateSlots = computeUpcomingSlots({
      config: queueConfig,
      existingScheduledIsos,
      count: 36,
    });

    if (!candidateSlots.length) {
      return NextResponse.json(
        { error: "All upcoming recurring queue slots are full. Add more time slots or schedule manually." },
        { status: 409 },
      );
    }

    const publicationAllowance = await checkWorkspacePublicationAllowance(workspaceId, selectedAccounts.length, {
      targetDateIso: candidateSlots[0],
    });
    if (!publicationAllowance.ok) {
      return NextResponse.json(
        {
          error: publicationAllowance.message,
          code: publicationAllowance.code,
          used: publicationAllowance.used,
          limit: publicationAllowance.limit,
        },
        { status: publicationAllowance.status },
      );
    }

    const evergreenEnabled = Boolean(body?.evergreenRepeat ?? body?.evergreenEnabled);
    const cyclesRaw = Number(body?.evergreenCycles);
    const evergreenCycles = evergreenEnabled
      ? (Number.isInteger(cyclesRaw) && cyclesRaw >= 1 && cyclesRaw <= 12 ? cyclesRaw : 3)
      : 0;
    const daysRaw = Number(body?.evergreenRepeatDays ?? queueRow?.evergreen_cooldown_days);
    const evergreenRepeatDays = evergreenEnabled
      ? (Number.isInteger(daysRaw) && daysRaw >= 7 && daysRaw <= 180 ? daysRaw : DEFAULT_QUEUE_CONFIG.evergreenCooldownDays)
      : DEFAULT_QUEUE_CONFIG.evergreenCooldownDays;

    // Atomic slot pick + quota enforcement + optional draft creation + target insert
    // Metadata columns synced in RPC: evergreen_enabled, evergreen_repeat_days, evergreen_remaining_cycles.
    const admin = createAdminClient();
    const { data: queuedResult, error: rpcError } = await admin.rpc("arstar_queue_content_atomic", {
      p_actor_id: userId,
      p_brand_id: brandId,
      p_content_id: contentId || null,
      p_new_content: rpcNewContent,
      p_account_ids: explicitAccountIds,
      p_candidate_slots: candidateSlots,
      p_evergreen_enabled: evergreenEnabled,
      p_evergreen_repeat_days: evergreenRepeatDays,
      p_evergreen_cycles: evergreenCycles,
    });

    if (rpcError) {
      const mapped = mapAtomicQueueError(rpcError.message, rpcError.code);
      return NextResponse.json(mapped.body, { status: mapped.status });
    }

    const resultObj = (queuedResult && typeof queuedResult === "object" ? queuedResult : {}) as {
      contentId?: string;
      scheduledAt?: string;
      targetIds?: string[];
      evergreenEnabled?: boolean;
      evergreenRepeatDays?: number | null;
      evergreenRemainingCycles?: number;
    };

    const resolvedContentId = resultObj.contentId ?? contentId;
    const scheduledAt = resultObj.scheduledAt ?? candidateSlots[0];
    const nextAvailableAfter = computeNextOpenSlot({
      config: queueConfig,
      existingScheduledIsos: [...existingScheduledIsos, scheduledAt],
    });

    return NextResponse.json(
      {
        scheduledAt,
        nextAvailableAfter,
        contentId: resolvedContentId,
        evergreenEnabled: Boolean(resultObj.evergreenEnabled),
        evergreen_remaining_cycles: resultObj.evergreenRemainingCycles ?? evergreenCycles,
        targetIds: resultObj.targetIds ?? [],
      },
      { status: 201 },
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not add post to publishing queue.";
    return NextResponse.json({ error: message }, { status: message.includes("Authentication") ? 401 : 500 });
  }
}
