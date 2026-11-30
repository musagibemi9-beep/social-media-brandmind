import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireVerifiedStepUp } from "@/lib/auth/require-step-up";
import { validatePublishingPreflight } from "@/lib/social/publishing-preflight";
import { inspectMediaForPlatform } from "@/lib/media/media-readiness";
import { getPublishingAuthorizationHealth } from "@/lib/publishing/recovery-guidance";
import { checkWorkspacePublicationAllowance } from "@/lib/billing/entitlements";
import { reconcileContentPublishingState } from "@/lib/publishing/reconcile-content-state";
import { DEFAULT_QUEUE_CONFIG, computeNextOpenSlot } from "@/lib/publishing/queue-slots";

const LOCKED_SCHEDULE_STATUSES = new Set(["published", "partial", "publishing", "failed", "needs_review", "archived"]);

export async function POST(request: Request) {
  try {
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
      socialAccountIds?: unknown[];
      evergreenRepeat?: boolean;
      evergreenEnabled?: boolean;
      evergreenCycles?: number;
      evergreenRepeatDays?: number;
    } | null;

    const contentId = typeof body?.contentId === "string" ? body.contentId.trim() : "";
    if (!contentId) {
      return NextResponse.json({ error: "contentId is required." }, { status: 400 });
    }

    const { data: content, error: contentLookupError } = await supabase
      .from("content_items")
      .select("id,brand_id,status,caption,media_urls,brands(workspace_id,status)")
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

    const [{ data: queueRow }, { data: allBrandAccounts }, { data: queuedTargets }] = await Promise.all([
      supabase
        .from("arstar_brand_publishing_queues")
        .select("*")
        .eq("brand_id", content.brand_id)
        .maybeSingle(),
      supabase
        .from("social_accounts")
        .select("id,brand_id,status,platform,account_name,username,token_expires_at,refresh_token_encrypted,refresh_token_expires_at,metadata")
        .eq("brand_id", content.brand_id),
      supabase
        .from("content_targets")
        .select("scheduled_at, content_items!inner(brand_id)")
        .eq("content_items.brand_id", content.brand_id)
        .eq("status", "queued")
        .not("scheduled_at", "is", null)
        .limit(200),
    ]);

    const explicitAccountIds = Array.isArray(body?.socialAccountIds)
      ? [...new Set(body.socialAccountIds.filter((v): v is string => typeof v === "string" && v.trim().length > 0).map((v) => v.trim()))]
      : [];

    const activeUsableAccounts = (allBrandAccounts ?? []).filter((account) => {
      const archived = Boolean(
        account.metadata &&
        typeof account.metadata === "object" &&
        !Array.isArray(account.metadata) &&
        (account.metadata as Record<string, unknown>).brandmindArchived === true,
      );
      if (archived) return false;
      return getPublishingAuthorizationHealth({
        accountStatus: account.status,
        tokenExpiresAt: account.token_expires_at,
        hasRefreshToken: Boolean(account.refresh_token_encrypted),
        refreshTokenExpiresAt: account.refresh_token_expires_at,
      }).usable;
    });

    const configuredDefaultIds: string[] = Array.isArray(queueRow?.default_account_ids)
      ? queueRow.default_account_ids
      : [];

    let selectedAccounts = explicitAccountIds.length
      ? (allBrandAccounts ?? []).filter((a) => explicitAccountIds.includes(a.id))
      : configuredDefaultIds.length
        ? activeUsableAccounts.filter((a) => configuredDefaultIds.includes(a.id))
        : activeUsableAccounts;

    if (!explicitAccountIds.length && configuredDefaultIds.length && !selectedAccounts.length) {
      selectedAccounts = activeUsableAccounts;
    }

    if (explicitAccountIds.length && selectedAccounts.length !== explicitAccountIds.length) {
      return NextResponse.json({ error: "One or more selected social accounts were not found or belong to another brand." }, { status: 404 });
    }
    if (!selectedAccounts.length) {
      return NextResponse.json({ error: "Connect at least one social account for this brand before adding to the queue." }, { status: 409 });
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

    const selectedMedia = Array.isArray(content.media_urls)
      ? content.media_urls.filter((value): value is string => typeof value === "string")
      : [];

    for (const account of selectedAccounts) {
      const validation = validatePublishingPreflight({
        platform: account.platform,
        caption: content.caption ?? "",
        mediaUrls: selectedMedia,
      });
      if (!validation.valid) {
        return NextResponse.json(
          { error: validation.message, code: validation.code, platform: account.platform },
          { status: 400 },
        );
      }
    }

    for (const platform of new Set(selectedAccounts.map((a) => a.platform))) {
      const readiness = await inspectMediaForPlatform({ platform, mediaUrls: selectedMedia });
      const blocked = readiness.items.find((item) => item.status === "blocked");
      if (blocked) {
        return NextResponse.json(
          { error: blocked.message, code: blocked.code, platform },
          { status: 400 },
        );
      }
    }

    const joinedBrand = Array.isArray(content.brands) ? content.brands[0] : content.brands;
    const workspaceId = joinedBrand && typeof joinedBrand === "object"
      ? (joinedBrand as { workspace_id?: string | null }).workspace_id ?? null
      : null;
    if (!workspaceId) {
      return NextResponse.json({ error: "Workspace allowance could not be verified for this brand." }, { status: 503 });
    }

    const publicationAllowance = await checkWorkspacePublicationAllowance(workspaceId, selectedAccounts.length);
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

    const scheduledAt = computeNextOpenSlot({
      config: {
        timezone: queueRow?.timezone ?? DEFAULT_QUEUE_CONFIG.timezone,
        slotDays: Array.isArray(queueRow?.slot_days) ? queueRow.slot_days : DEFAULT_QUEUE_CONFIG.slotDays,
        slotTimes: Array.isArray(queueRow?.slot_times) ? queueRow.slot_times : DEFAULT_QUEUE_CONFIG.slotTimes,
      },
      existingScheduledIsos: (queuedTargets ?? []).map((t) => t.scheduled_at),
    });

    const nowIso = new Date().toISOString();
    const rows = selectedAccounts.map((account) => ({
      content_id: content.id,
      social_account_id: account.id,
      status: "queued",
      scheduled_at: scheduledAt,
      last_error: null,
      updated_at: nowIso,
    }));

    const { data: inserted, error: insertError } = await supabase
      .from("content_targets")
      .insert(rows)
      .select("*");

    if (insertError?.code === "23514") {
      return NextResponse.json(
        { error: "Published, processing, or historical content cannot be scheduled directly.", code: "CONTENT_HISTORY_LOCKED" },
        { status: 409 },
      );
    }
    if (insertError?.code === "23505" || (!insertError && !inserted?.length)) {
      return NextResponse.json(
        { error: "This post already has queued destinations. Open Calendar to adjust its timing." },
        { status: 409 },
      );
    }
    if (insertError) throw new Error(insertError.message);

    const evergreenEnabled = Boolean(body?.evergreenRepeat ?? body?.evergreenEnabled);
    if (evergreenEnabled) {
      const cyclesRaw = Number(body?.evergreenCycles);
      const cycles = Number.isInteger(cyclesRaw) && cyclesRaw >= 1 && cyclesRaw <= 12 ? cyclesRaw : 3;
      const daysRaw = Number(body?.evergreenRepeatDays ?? queueRow?.evergreen_cooldown_days);
      const repeatDays = Number.isInteger(daysRaw) && daysRaw >= 7 && daysRaw <= 180
        ? daysRaw
        : DEFAULT_QUEUE_CONFIG.evergreenCooldownDays;

      await createAdminClient()
        .from("content_items")
        .update({
          evergreen_enabled: true,
          evergreen_repeat_days: repeatDays,
          evergreen_remaining_cycles: cycles,
        })
        .eq("id", content.id)
        .in("status", ["draft", "approved", "scheduled"]);
    }

    await reconcileContentPublishingState(content.id);

    const nextAvailableAfter = computeNextOpenSlot({
      config: {
        timezone: queueRow?.timezone ?? DEFAULT_QUEUE_CONFIG.timezone,
        slotDays: Array.isArray(queueRow?.slot_days) ? queueRow.slot_days : DEFAULT_QUEUE_CONFIG.slotDays,
        slotTimes: Array.isArray(queueRow?.slot_times) ? queueRow.slot_times : DEFAULT_QUEUE_CONFIG.slotTimes,
      },
      existingScheduledIsos: [...(queuedTargets ?? []).map((t) => t.scheduled_at), scheduledAt],
    });

    return NextResponse.json(
      {
        scheduledAt,
        nextAvailableAfter,
        contentId: content.id,
        evergreenEnabled,
        targets: inserted ?? [],
      },
      { status: 201 },
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not add post to publishing queue.";
    return NextResponse.json({ error: message }, { status: message.includes("Authentication") ? 401 : 500 });
  }
}
