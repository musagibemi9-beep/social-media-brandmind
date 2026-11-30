import { NextResponse } from "next/server";
import { reconcileContentPublishingState } from "@/lib/publishing/reconcile-content-state";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { validatePublishingPreflight } from "@/lib/social/publishing-preflight";
import { inspectMediaForPlatform } from "@/lib/media/media-readiness";
import { getPublishingAuthorizationHealth } from "@/lib/publishing/recovery-guidance";
import { requireVerifiedStepUp } from "@/lib/auth/require-step-up";
import { checkWorkspacePublicationAllowance } from "@/lib/billing/entitlements";

const LOCKED_SCHEDULE_STATUSES = new Set(["published", "partial", "publishing", "failed", "needs_review", "archived"]);

export async function GET(request: Request) {
  try {
    const supabase = await createClient();
    const { data: claims, error: authError } = await supabase.auth.getClaims();
    if (authError || !claims?.claims?.sub) throw new Error("Authentication required.");
    const url = new URL(request.url);
    const contentId = url.searchParams.get("contentId");
    let query = supabase.from("content_targets").select("id,content_id,social_account_id,status,scheduled_at,published_at,provider_post_id,last_error,attempt_count,social_accounts(platform,account_name,username)").order("scheduled_at", { ascending: true });
    if (contentId) query = query.eq("content_id", contentId);
    const { data, error } = await query;
    if (error) throw new Error(error.message);
    return NextResponse.json({ targets: data ?? [] });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to load publishing targets.";
    return NextResponse.json({ error: message }, { status: message.includes("Authentication") ? 401 : 500 });
  }
}

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const { data: claims, error: authError } = await supabase.auth.getClaims();
    if (authError || !claims?.claims?.sub) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }

    if (!(await requireVerifiedStepUp())) return NextResponse.json({error:"Complete two-factor verification before scheduling.",code:"MFA_STEP_UP_REQUIRED"},{status:403});

    const body = await request.json() as { targetId?: string; previousScheduledAt?: string | null; contentId?: string; socialAccountIds?: unknown[]; scheduledAt?: string | null };
    const contentId = typeof body.contentId === "string" ? body.contentId.trim() : "";
    const accountIds = Array.isArray(body.socialAccountIds)
      ? [...new Set(body.socialAccountIds.filter((value): value is string => typeof value === "string" && value.trim().length > 0).map((value) => value.trim()))]
      : [];
    if (!contentId || !accountIds.length) {
      return NextResponse.json({ error: "contentId and at least one social account are required." }, { status: 400 });
    }

    const scheduledAt = body.scheduledAt ?? null;
    if (scheduledAt !== null) {
      const timestamp = Date.parse(scheduledAt);
      if (!Number.isFinite(timestamp) || timestamp <= Date.now()) {
        return NextResponse.json({ error: "Choose a valid future publishing time." }, { status: 400 });
      }
    }

    const { data: content, error: contentLookupError } = await supabase
      .from("content_items")
      .select("id,brand_id,status,caption,media_urls,brands(workspace_id)")
      .eq("id", contentId)
      .maybeSingle();
    if (contentLookupError) throw new Error(contentLookupError.message);
    if (!content) return NextResponse.json({ error: "Content not found or access denied." }, { status: 404 });
    if (LOCKED_SCHEDULE_STATUSES.has(content.status)) {
      return NextResponse.json(
        { error: "Published, processing, or historical content cannot be scheduled directly. Duplicate it to create a new draft.", code: "CONTENT_HISTORY_LOCKED" },
        { status: 409 },
      );
    }

    const { data: accounts, error: accountsError } = await supabase
      .from("social_accounts")
      .select("id,brand_id,status,platform,account_name,username,token_expires_at,refresh_token_encrypted,refresh_token_expires_at")
      .in("id", accountIds);
    if (accountsError) throw new Error(accountsError.message);
    if (!accounts || accounts.length !== accountIds.length) {
      return NextResponse.json({ error: "One or more selected social accounts were not found or are not accessible." }, { status: 404 });
    }
    if (accounts.some((account) => account.brand_id !== content.brand_id)) {
      return NextResponse.json({ error: "Every publishing destination must belong to the same brand as this content." }, { status: 400 });
    }
    const unusableAccount = accounts.find((account) => !getPublishingAuthorizationHealth({
      accountStatus: account.status,
      tokenExpiresAt: account.token_expires_at,
      hasRefreshToken: Boolean(account.refresh_token_encrypted),
      refreshTokenExpiresAt: account.refresh_token_expires_at,
    }).usable);
    if (unusableAccount) {
      const label = unusableAccount.account_name || unusableAccount.username || unusableAccount.platform;
      return NextResponse.json({
        error: `Reconnect ${label} before scheduling. Its authorization is no longer usable.`,
      }, { status: 409 });
    }
    // Shared API-side validation for every selected destination. Check all
    // destinations BEFORE inserting queued targets or changing content status.
    for (const account of accounts) {
      const validation = validatePublishingPreflight({
        platform: account.platform,
        caption: content.caption ?? "",
        mediaUrls: Array.isArray(content.media_urls) ? content.media_urls : [],
      });
      if (!validation.valid) {
        return NextResponse.json({
          error: validation.message, code: validation.code, platform: account.platform,
        }, { status: 400 });
      }
    }

    // Media checks run before changing a queued target. Existing scheduled
    // destinations are untouched until the user explicitly reschedules them.
    const selectedMedia = Array.isArray(content.media_urls)
      ? content.media_urls.filter((value): value is string => typeof value === "string")
      : [];
    for (const platform of new Set(accounts.map((account) => account.platform))) {
      const readiness = await inspectMediaForPlatform({
        platform, mediaUrls: selectedMedia,
      });
      const blocked = readiness.items.find((item) => item.status === "blocked");
      if (blocked) {
        return NextResponse.json({
          error: blocked.message, code: blocked.code, platform,
        }, { status: 400 });
      }
    }

    if (body.targetId === undefined) {
      const joinedBrand = Array.isArray(content.brands) ? content.brands[0] : content.brands;
      const workspaceId =
        joinedBrand && typeof joinedBrand === "object"
          ? (joinedBrand as { workspace_id?: string | null }).workspace_id ?? null
          : null;
      if (!workspaceId) {
        return NextResponse.json({ error: "Workspace allowance could not be verified for this brand." }, { status: 503 });
      }
      const publicationAllowance = await checkWorkspacePublicationAllowance(workspaceId, accountIds.length);
      if (!publicationAllowance.ok) {
        return NextResponse.json({
          error: publicationAllowance.message,
          code: publicationAllowance.code,
          used: publicationAllowance.used,
          limit: publicationAllowance.limit,
        }, { status: publicationAllowance.status });
      }
    }

    const rows = accountIds.map((socialAccountId) => ({
      content_id: contentId,
      social_account_id: socialAccountId,
      status: "queued",
      scheduled_at: scheduledAt,
      last_error: null,
      updated_at: new Date().toISOString(),
    }));
    const targets = supabase.from("content_targets");
    let write;
    if (body.targetId !== undefined) {
      if (typeof body.targetId !== "string" || !body.targetId || accountIds.length !== 1 || !scheduledAt ||
          (typeof body.previousScheduledAt !== "string" && body.previousScheduledAt !== null)) {
        return NextResponse.json({ error: "Refresh the calendar and select one scheduled post." }, { status: 400 });
      }
      const move = targets.update({ scheduled_at: scheduledAt, updated_at: rows[0].updated_at })
        .eq("id", body.targetId).eq("content_id", contentId).eq("social_account_id", accountIds[0])
        .eq("status", "queued").is("published_at", null).is("provider_post_id", null);
      write = body.previousScheduledAt === null ? move.is("scheduled_at", null) : move.eq("scheduled_at", body.previousScheduledAt);
    } else {
      write = targets.insert(rows);
    }
    const { data, error } = await write.select("*");
    if (error?.code === "23514") {
      return NextResponse.json(
        { error: "Published, processing, or historical content cannot be scheduled directly. Duplicate it to create a new draft.", code: "CONTENT_HISTORY_LOCKED" },
        { status: 409 },
      );
    }
    if (error?.code === "23505" || (!error && !data?.length)) {
      return NextResponse.json({ error: "This destination already exists or has changed. Refresh the calendar to see its current status." }, { status: 409 });
    }
    if (error) throw new Error(error.message);

    if (scheduledAt) {
      await reconcileContentPublishingState(contentId);
    } else {
      const { error: resetError } = await createAdminClient().rpc("reset_content_draft_if_no_targets", {
        p_content_id: contentId,
      });
      if (resetError) throw new Error(resetError.message);
    }
    return NextResponse.json({ targets: data ?? [] }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to save publishing targets.";
    return NextResponse.json({ error: message, }, { status: message.includes("Authentication") ? 401 : 500 });
  }
}


export async function DELETE(request: Request) {
  try {
    const supabase = await createClient();
    const { data: claims, error: authError } = await supabase.auth.getClaims();
    if (authError || !claims?.claims?.sub) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }
    const url = new URL(request.url);
    const targetId = url.searchParams.get("targetId");
    if (!targetId) return NextResponse.json({ error: "targetId is required." }, { status: 400 });

    const { data: target, error: lookupError } = await supabase
      .from("content_targets")
      .select("id,content_id,status,updated_at")
      .eq("id", targetId)
      .maybeSingle();
    if (lookupError) throw new Error(lookupError.message);
    if (!target) return NextResponse.json({ error: "Scheduled destination not found." }, { status: 404 });
    if (target.status !== "queued") {
      return NextResponse.json({ error: "Only queued posts can be removed from the calendar." }, { status: 409 });
    }

    const { data: deleted, error: deleteError } = await supabase.from("content_targets").delete()
      .eq("id", targetId).eq("status", "queued").eq("updated_at", target.updated_at)
      .eq("attempt_count", 0).is("provider_post_id", null).is("published_at", null).select("id").maybeSingle();
    if (deleteError) throw new Error(deleteError.message);
    if (!deleted) return NextResponse.json({ error: "This destination changed or has publishing history. Refresh the calendar." }, { status: 409 });

    const { error: resetError } = await createAdminClient().rpc("reset_content_draft_if_no_targets", {
      p_content_id: target.content_id,
    });
    if (resetError) throw new Error(resetError.message);
    return NextResponse.json({ success: true, contentId: target.content_id });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to remove scheduled post.";
    return NextResponse.json({ error: message, }, { status: message.includes("Authentication") ? 401 : 500 });
  }
}
