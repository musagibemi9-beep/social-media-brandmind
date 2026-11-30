import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { publishToSocialAccount, SocialPublishError } from "@/lib/social/social-publishing";
import { recordOperationalEvent, resolveOperationalEvent } from "@/lib/operations/monitoring";
import { markWorkerFailed, markWorkerStarted, markWorkerSucceeded } from "@/lib/operations/worker-heartbeats";
import { validatePublishingAccountGuard } from "@/lib/publishing/publishing-target-account-guard";
import { reconcileContentPublishingState } from "@/lib/publishing/reconcile-content-state";
import { isUncertainPublishFailure, UNCONFIRMED_PUBLISHING_MESSAGE } from "@/lib/publishing/uncertain-publish";
import { DEFAULT_PUBLISH_BUDGET_MS, hasPublishHeadroom } from "@/lib/publishing/execution-budget";
import {
  checkWorkspacePublicationAllowance,
  reserveWorkspacePublicationQuota,
  settleWorkspacePublicationQuota,
} from "@/lib/billing/entitlements";
import { DEFAULT_QUEUE_CONFIG, computeNextOpenSlot } from "@/lib/publishing/queue-slots";

export const maxDuration = 60;

async function isAuthorizedScheduler(request: Request) {
  const authorization = request.headers.get("authorization") ?? "";
  const cronSecret = process.env.CRON_SECRET;
  if (cronSecret && authorization === `Bearer ${cronSecret}`) return true;

  // Supabase Cron keeps its random bearer token in Vault. Verify it through
  // a narrowly scoped RPC so no Vercel environment-variable update is needed.
  const candidateToken = authorization.startsWith("Bearer ") ? authorization.slice(7).trim() : "";
  if (!candidateToken) return false;

  try {
    const client = createAdminClient();
    const { data, error } = await client.rpc("verify_brandmind_publishing_cron_token", {
      candidate_token: candidateToken,
    });
    return !error && data === true;
  } catch {
    return false;
  }
}

async function processScheduledPosts(request: Request) {
  if (!(await isAuthorizedScheduler(request))) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  const startedAtMs = Date.now();
  await markWorkerStarted("publishing-processor");
  try {
    const supabase = createAdminClient();
    const now = new Date().toISOString();
    const { data: targets, error } = await supabase.from("content_targets").select("id,content_id,social_account_id,attempt_count").eq("status", "queued").lte("scheduled_at", now).order("scheduled_at", { ascending: true }).limit(3);
    if (error) throw new Error(error.message);
    const results: Array<{ id: string; contentId: string; status: "published" | "failed" | "uncertain"; error?: string }> = [];
    const deadlineMs = startedAtMs + DEFAULT_PUBLISH_BUDGET_MS;
    for (const target of targets ?? []) {
      if (!hasPublishHeadroom(startedAtMs)) break;
      const { data: claimed } = await supabase.from("content_targets").update({ status: "publishing", attempt_count: (target.attempt_count ?? 0) + 1, updated_at: now }).eq("id", target.id).eq("status", "queued").select("id").maybeSingle();
      if (!claimed) continue;
      let pubWorkspaceId: string | null = null;
      const pubRequestKey = crypto.randomUUID();
      let pubReserved = false;
      let pubSettlementState: "committed" | "released" = "released";
      try {
        const { error: attemptError } = await supabase.from("publishing_attempts").insert({
          content_target_id: target.id, status: "started",
        });
        if (attemptError) throw new Error("Publishing attempt could not be recorded. Provider dispatch was blocked.");
        const { data: content } = await supabase.from("content_items").select("brand_id,title,caption,media_urls,brands(status,workspace_id)").eq("id", target.content_id).single();
        const { data: account } = await supabase.from("social_accounts").select("id,brand_id,status,platform,provider_account_id,access_token_encrypted,refresh_token_encrypted,token_expires_at,refresh_token_expires_at,metadata").eq("id", target.social_account_id).single();
        if (!content || !account) throw new Error("Publishing target data could not be loaded.");
        const joinedBrand = Array.isArray(content.brands) ? content.brands[0] : content.brands;
        const brandStatus = joinedBrand && typeof joinedBrand === "object" ? (joinedBrand as { status?: string | null }).status ?? null : null;
        const workspaceId = joinedBrand && typeof joinedBrand === "object" ? (joinedBrand as { workspace_id?: string | null }).workspace_id ?? null : null;
        pubWorkspaceId = workspaceId;
        // Recheck authorization at execution time. An account or brand may have been
        // disconnected or archived after the destination was originally queued.
        const guard = validatePublishingAccountGuard({
          contentBrandId: content.brand_id,
          accountBrandId: account.brand_id,
          accountStatus: account.status,
          brandStatus,
          metadata: account.metadata,
        });
        if (!guard.valid) throw new SocialPublishError(guard.message, 409, { code: guard.code });
        if (!workspaceId) {
          throw new SocialPublishError("Workspace publication allowance could not be verified.", 503, { code: "PUBLICATION_QUOTA_UNAVAILABLE" });
        }
        const publicationReservation = await reserveWorkspacePublicationQuota({
          workspaceId,
          targetIds: [target.id],
          requestKey: pubRequestKey,
          ttlSeconds: 180,
        });
        if (!publicationReservation.ok) {
          throw new SocialPublishError(publicationReservation.message, publicationReservation.status, { code: publicationReservation.code });
        }
        pubReserved = true;
        const result = await publishToSocialAccount(
          account,
          { title: content.title, caption: content.caption, media_urls: Array.isArray(content.media_urls) ? content.media_urls.filter((value): value is string => typeof value === "string") : [] },
          { deadlineMs },
        );
        pubSettlementState = "committed";
        const publishedAt = new Date().toISOString();
        let { error: targetWriteError } = await supabase.from("content_targets")
          .update({ status: "published", published_at: publishedAt, provider_post_id: result.providerPostId, last_error: null, updated_at: publishedAt })
          .eq("id", target.id)
          .eq("status", "publishing");
        if (targetWriteError) {
          ({ error: targetWriteError } = await supabase.from("content_targets")
            .update({ status: "published", published_at: publishedAt, provider_post_id: result.providerPostId, last_error: null, updated_at: publishedAt })
            .eq("id", target.id)
            .eq("status", "publishing"));
        }
        if (targetWriteError) throw new SocialPublishError(
          "Provider accepted the post but recording the result failed.", 503,
          { code: "PUBLISH_RESULT_NOT_SAVED", providerPostId: result.providerPostId },
        );
        await supabase.from("publishing_attempts").update({ status: "succeeded", provider_response: result.response }).eq("content_target_id", target.id).eq("status", "started");
        await resolveOperationalEvent("publishing-target:" + target.id);
        results.push({ id: target.id, contentId: target.content_id, status: "published" });
      } catch (publishError) {
        const uncertain = isUncertainPublishFailure(publishError);
        if (uncertain) {
          pubSettlementState = "committed";
        }
        const message = uncertain ? UNCONFIRMED_PUBLISHING_MESSAGE
          : publishError instanceof Error ? publishError.message : "Publishing failed.";
        const providerResponse = publishError instanceof SocialPublishError ? publishError.providerResponse : null;
        if (uncertain) {
          // Keep the destination in publishing until it is manually verified.
          // The watchdog alerts on stale publishing; it never auto-reposts.
          await supabase.from("content_targets")
            .update({ last_error: message, updated_at: new Date().toISOString() })
            .eq("id", target.id).eq("status", "publishing").is("provider_post_id", null).is("published_at", null);
        } else {
          await supabase.from("content_targets")
            .update({ status: "failed", last_error: message, updated_at: new Date().toISOString() })
            .eq("id", target.id).eq("status", "publishing").is("provider_post_id", null).is("published_at", null);
          await supabase.from("publishing_attempts")
            .update({ status: "failed", error_message: message, provider_response: providerResponse })
            .eq("content_target_id", target.id).eq("status", "started");
        }
        const { data: failedContent } = await supabase
          .from("content_items")
          .select("brand_id")
          .eq("id", target.content_id)
          .maybeSingle();
        await recordOperationalEvent({
          dedupeKey: "publishing-target:" + target.id,
          category: "publishing",
          severity: uncertain ? "warning" : "error",
          source: "api/publishing/process",
          summary: message,
          brandId: failedContent?.brand_id ?? null,
          contentId: target.content_id,
          contentTargetId: target.id,
          socialAccountId: target.social_account_id,
          details: {
            providerResponse,
            attemptCount: (target.attempt_count ?? 0) + 1,
            uncertain,
            nextStep: uncertain ? "Check provider history before manual resolution. Never automatically retry an unconfirmed attempt." : "Review the provider's confirmed rejection.",
          },
        });
        results.push({ id: target.id, contentId: target.content_id, status: uncertain ? "uncertain" : "failed", error: message });
      } finally {
        if (pubReserved && pubWorkspaceId) {
          await settleWorkspacePublicationQuota({
            workspaceId: pubWorkspaceId,
            requestKey: pubRequestKey,
            state: pubSettlementState,
          });
        }
        // Reconciliation failures must never reclassify a provider success as a
        // failed social post, or cause the worker to blindly republish it.
        try {
          await reconcileContentPublishingState(target.content_id);
          await resolveOperationalEvent("content-state:" + target.content_id);
        } catch {
          try {
            await recordOperationalEvent({
              dedupeKey: "content-state:" + target.content_id,
              category: "publishing",
              severity: "warning",
              source: "api/publishing/process",
              summary: "The provider result was saved, but the parent content status could not be synchronized.",
              contentId: target.content_id,
              contentTargetId: target.id,
            });
          } catch {
            // Keep the saved per-target outcome authoritative.
          }
        }
      }
    }
    // Automatically queue the next evergreen cycle when a post with explicit
    // evergreen opt-in completes publishing across its targets.
    const publishedContentIds = [...new Set(results.filter((r) => r.status === "published").map((r) => r.contentId))];
    for (const contentId of publishedContentIds) {
      if (!hasPublishHeadroom(startedAtMs)) break;
      try {
        const { data: item } = await supabase
          .from("content_items")
          .select("id,brand_id,created_by,title,caption,hashtags,platform,format,objective,source_content,source_url,ai_rationale,media_urls,status,evergreen_enabled,evergreen_repeat_days,evergreen_remaining_cycles,evergreen_source_id,brands(workspace_id,status)")
          .eq("id", contentId)
          .maybeSingle();

        if (!item || item.status !== "published" || !item.evergreen_enabled || (item.evergreen_remaining_cycles ?? 0) <= 0) {
          continue;
        }
        const rootId = item.evergreen_source_id ?? item.id;
        const { data: existingCycle } = await supabase
          .from("content_items")
          .select("id")
          .eq("evergreen_source_id", rootId)
          .in("status", ["draft", "approved", "scheduled"])
          .limit(1)
          .maybeSingle();
        if (existingCycle) continue;

        const joinedBrand = Array.isArray(item.brands) ? item.brands[0] : item.brands;
        const workspaceId = joinedBrand && typeof joinedBrand === "object"
          ? (joinedBrand as { workspace_id?: string | null }).workspace_id ?? null
          : null;
        const brandStatus = joinedBrand && typeof joinedBrand === "object"
          ? (joinedBrand as { status?: string | null }).status ?? null
          : null;
        if (!workspaceId || brandStatus === "archived") continue;

        const [{ data: oldTargets }, { data: queueRow }, { data: futureQueued }] = await Promise.all([
          supabase.from("content_targets").select("social_account_id").eq("content_id", item.id).eq("status", "published"),
          supabase.from("arstar_brand_publishing_queues").select("*").eq("brand_id", item.brand_id).maybeSingle(),
          supabase.from("content_targets").select("scheduled_at, content_items!inner(brand_id)").eq("content_items.brand_id", item.brand_id).eq("status", "queued").not("scheduled_at", "is", null).limit(200),
        ]);

        const candidateIds = [...new Set((oldTargets ?? []).map((t) => t.social_account_id))];
        if (!candidateIds.length) continue;

        const { data: accounts } = await supabase
          .from("social_accounts")
          .select("id,brand_id,status,metadata")
          .in("id", candidateIds);

        const usableIds = (accounts ?? [])
          .filter((acc) => validatePublishingAccountGuard({
            contentBrandId: item.brand_id,
            accountBrandId: acc.brand_id,
            accountStatus: acc.status,
            brandStatus,
            metadata: acc.metadata,
          }).valid)
          .map((acc) => acc.id);

        if (!usableIds.length) continue;

        const allowance = await checkWorkspacePublicationAllowance(workspaceId, usableIds.length);
        if (!allowance.ok) continue;

        const repeatDays = item.evergreen_repeat_days ?? queueRow?.evergreen_cooldown_days ?? DEFAULT_QUEUE_CONFIG.evergreenCooldownDays;
        const nextRemaining = Math.max(0, (item.evergreen_remaining_cycles ?? 1) - 1);
        const nextScheduledAt = computeNextOpenSlot({
          config: queueRow
            ? { timezone: queueRow.timezone, slotDays: queueRow.slot_days, slotTimes: queueRow.slot_times }
            : DEFAULT_QUEUE_CONFIG,
          existingScheduledIsos: (futureQueued ?? []).map((t) => t.scheduled_at),
          afterMs: Date.now() + repeatDays * 86_400_000,
        });

        const { data: cloned } = await supabase
          .from("content_items")
          .insert({
            brand_id: item.brand_id,
            created_by: item.created_by,
            title: item.title,
            caption: item.caption,
            hashtags: item.hashtags,
            platform: item.platform,
            format: item.format,
            objective: item.objective,
            source_content: item.source_content,
            source_url: item.source_url,
            ai_rationale: item.ai_rationale,
            media_urls: item.media_urls,
            status: "scheduled",
            scheduled_at: nextScheduledAt,
            provider_post_ids: {},
            evergreen_enabled: nextRemaining > 0,
            evergreen_repeat_days: repeatDays,
            evergreen_remaining_cycles: nextRemaining,
            evergreen_source_id: rootId,
          })
          .select("id")
          .single();

        if (cloned?.id) {
          await supabase.from("content_targets").insert(
            usableIds.map((socialAccountId) => ({
              content_id: cloned.id,
              social_account_id: socialAccountId,
              status: "queued",
              scheduled_at: nextScheduledAt,
              updated_at: new Date().toISOString(),
            })),
          );
          await supabase
            .from("content_items")
            .update({ evergreen_remaining_cycles: 0 })
            .eq("id", item.id);
        }
      } catch {
        // Never allow optional evergreen cloning to disturb confirmed publishing responses.
      }
    }

    await resolveOperationalEvent("worker:publishing-processor");
    await markWorkerSucceeded("publishing-processor", startedAtMs, { processed: results.length, published: results.filter((item) => item.status === "published").length, failed: results.filter((item) => item.status === "failed").length, uncertain: results.filter((item) => item.status === "uncertain").length });
    return NextResponse.json({ processed: results.length, results });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Publishing processor failed.";
    await markWorkerFailed("publishing-processor", startedAtMs, message);
    await recordOperationalEvent({
      dedupeKey: "worker:publishing-processor",
      category: "scheduler",
      severity: "critical",
      source: "api/publishing/process",
      summary: message,
    });
    return NextResponse.json({ error: message }, { status: 500 });
  }
}


// Vercel Cron and external schedulers invoke GET endpoints.
export async function GET(request: Request) {
  return processScheduledPosts(request);
}

// Keep POST available for authenticated manual checks and existing callers.
export async function POST(request: Request) {
  return processScheduledPosts(request);
}
