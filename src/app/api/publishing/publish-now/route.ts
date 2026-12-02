import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { publishToSocialAccount, SocialPublishError } from "@/lib/social/social-publishing";
import { validatePublishingPreflight } from "@/lib/social/publishing-preflight";
import { inspectMediaForPlatform } from "@/lib/media/media-readiness";
import { recordOperationalEvent, resolveOperationalEvent } from "@/lib/operations/monitoring";
import { reconcileContentPublishingState } from "@/lib/publishing/reconcile-content-state";
import { isUncertainPublishFailure, UNCONFIRMED_PUBLISHING_MESSAGE } from "@/lib/publishing/uncertain-publish";
import { requireVerifiedStepUp } from "@/lib/auth/require-step-up";
import { allowLocalMcpDevelopmentToken } from "@/lib/oauth/dev-token-policy";
import { verifyAccessToken } from "@/lib/oauth/server";
import { isAuthorizedToPublish, readOAuthBearer } from "@/lib/oauth/publishing-delegation";
import { canUserPublishForBrand } from "@/lib/publishing/publish-now-authorization";
import { DEFAULT_PUBLISH_BUDGET_MS, hasPublishHeadroom } from "@/lib/publishing/execution-budget";
import {
  checkWorkspacePublicationAllowance,
  reserveWorkspacePublicationQuota,
  settleWorkspacePublicationQuota,
} from "@/lib/billing/entitlements";

export const maxDuration = 60;

export async function POST(request: Request) {
  const startedAtMs = Date.now();
  const deadlineMs = startedAtMs + DEFAULT_PUBLISH_BUDGET_MS;
  try {
    const supabase = await createClient();
    const authorization = request.headers.get("authorization");
    const bearerToken = readOAuthBearer(authorization);
    const delegated = bearerToken
      ? verifyAccessToken(bearerToken, new URL(request.url).origin)
      : null;
    // A request attempting bearer authentication must never fall back to
    // browser cookies or local-development impersonation on invalid credentials.
    if (authorization && !delegated) {
      return NextResponse.json({ error: "Invalid or expired BrandMind OAuth token.", code: "OAUTH_INVALID_TOKEN" }, {
        status: 401, headers: { "WWW-Authenticate": 'Bearer error="invalid_token"' },
      });
    }
    if (delegated && !isAuthorizedToPublish(delegated.scopes)) {
      return NextResponse.json({ error: "Reconnect BrandMind with publishing permission.", code: "OAUTH_PUBLISH_SCOPE_REQUIRED" }, {
        status: 403, headers: { "WWW-Authenticate": 'Bearer error="insufficient_scope", scope="brandmind:publish"' },
      });
    }
    const mcpUserId = request.headers.get("x-brandmind-mcp-user-id");
    const mcpToken = request.headers.get("x-brandmind-mcp-internal-token");
    const isMcpRequest =
      Boolean(mcpUserId) &&
      Boolean(mcpToken) &&
      allowLocalMcpDevelopmentToken(process.env) &&
      mcpToken === process.env.BRANDMIND_MCP_DEV_TOKEN &&
      mcpUserId === process.env.BRANDMIND_MCP_USER_ID;

    let userId: string | null = null;
    let db = supabase;

    if (delegated) {
      userId = delegated.userId;
      db = createAdminClient();
    } else if (isMcpRequest) {
      // Existing local-only testing path. Never enabled on Vercel production.
      userId = mcpUserId;
      db = createAdminClient();
    } else {
      const { data: claims, error: authError } = await supabase.auth.getClaims();
      userId = claims?.claims?.sub ?? null;
      if (authError || !userId) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
      if (!(await requireVerifiedStepUp())) return NextResponse.json({error:"Complete two-factor verification before publishing.",code:"MFA_STEP_UP_REQUIRED"},{status:403});
    }

    const body = await request.json();
    const brandId = typeof body.brandId === "string" ? body.brandId : "";
    const socialAccountIds = Array.isArray(body.socialAccountIds) ? body.socialAccountIds.filter((v: unknown): v is string => typeof v === "string") : [];
    const title = typeof body.title === "string" ? body.title.trim() : "";
    const caption = typeof body.caption === "string" ? body.caption : "";
    const hashtags = Array.isArray(body.hashtags) ? body.hashtags.filter((v: unknown): v is string => typeof v === "string") : [];
    const mediaUrls = Array.isArray(body.mediaUrls) ? body.mediaUrls.filter((v: unknown): v is string => typeof v === "string") : [];
    const publishedLink = typeof body.publishedLink === "string" ? body.publishedLink.trim() : "";

    if (!brandId || !title) return NextResponse.json({ error: "brandId and title are required." }, { status: 400 });
    if (!socialAccountIds.length) return NextResponse.json({ error: "Select at least one connected destination." }, { status: 400 });
    if (new Set(socialAccountIds).size !== socialAccountIds.length) {
      return NextResponse.json({ error: "Choose each publishing destination only once." }, { status: 400 });
    }
    if (!caption.trim()) return NextResponse.json({ error: "Caption is required." }, { status: 400 });
    if (mediaUrls.some((url: string) => !/^https?:\/\//i.test(url))) {
      return NextResponse.json({ error: "Media must be uploaded to permanent storage before publishing. Temporary browser blob URLs are not publishable." }, { status: 400 });
    }

    const { data: brand } = await db
      .from("brands")
      .select("id,workspace_id,status,workspaces!inner(owner_id)")
      .eq("id", brandId)
      .maybeSingle();
    const ownerId = brand?.workspaces && typeof brand.workspaces === "object" && !Array.isArray(brand.workspaces)
      ? (brand.workspaces as { owner_id?: string }).owner_id
      : undefined;
    const { data: membership } = brand?.workspace_id
      ? await db
          .from("workspace_members")
          .select("role")
          .eq("workspace_id", brand.workspace_id)
          .eq("user_id", userId)
          .maybeSingle()
      : { data: null };
    if (!brand || brand.status === "archived" || !canUserPublishForBrand({ userId, workspaceOwnerId: ownerId, memberRole: membership?.role })) {
      return NextResponse.json({ error: "Brand not found or access denied." }, { status: 404 });
    }

    const fullCaption = publishedLink && !caption.includes(publishedLink) ? `${caption.trim()}\n\n${publishedLink}` : caption.trim();

    // Validate full outgoing text, including any appended link, BEFORE changing
    // the content item or creating publishing attempts.
    const { data: destinationPlatforms, error: destinationsError } = await db
      .from("social_accounts")
      .select("id,platform,status")
      .eq("brand_id", brandId)
      .in("id", socialAccountIds);
    if (destinationsError) throw new Error(destinationsError.message);
    if (!destinationPlatforms || destinationPlatforms.length !== new Set(socialAccountIds).size ||
        destinationPlatforms.some((account) => account.status !== "connected")) {
      return NextResponse.json({ error: "One or more selected publishing destinations are unavailable for this brand." }, { status: 400 });
    }
    for (const destination of destinationPlatforms) {
      const validation = validatePublishingPreflight({
        platform: destination.platform, caption: fullCaption, mediaUrls,
      });
      if (!validation.valid) {
        return NextResponse.json({
          error: validation.message, code: validation.code, platform: destination.platform,
        }, { status: 400 });
      }
    }
    // Confirm stored media before atomically claiming the publishing targets:
    // this prevents a known missing/invalid asset from starting a provider
    // operation. No content or accounts are mutated during this probe.
    for (const platform of new Set(destinationPlatforms.map((account) => account.platform))) {
      const readiness = await inspectMediaForPlatform({ platform, mediaUrls });
      const blocked = readiness.items.find((item) => item.status === "blocked");
      if (blocked) {
        return NextResponse.json({
          error: blocked.message, code: blocked.code, platform,
        }, { status: 400 });
      }
    }

    const publicationAllowance = await checkWorkspacePublicationAllowance(brand.workspace_id, socialAccountIds.length);
    if (!publicationAllowance.ok) {
      return NextResponse.json({
        error: publicationAllowance.message,
        code: publicationAllowance.code,
        used: publicationAllowance.used,
        limit: publicationAllowance.limit,
      }, { status: publicationAllowance.status });
    }

    const contentId = typeof body.contentId === "string" && body.contentId.trim() ? body.contentId.trim() : null;
    const idempotencyKey = typeof body.idempotencyKey === "string" ? body.idempotencyKey.trim() : "";
    if (idempotencyKey && !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(idempotencyKey)) {
      return NextResponse.json({ error: "A valid publishing request ID is required." }, { status: 400 });
    }
    if (!contentId && !idempotencyKey) {
      return NextResponse.json({
        error: "Prepare a saved draft or provide a stable idempotencyKey (UUID) for Publish Now. Reuse the same key after a network timeout.",
      }, { status: 400 });
    }
    const contentFields = {
      title, caption: fullCaption, hashtags, platform: "multi-platform", format: "social-post",
      objective: body.objective ?? null, source_content: body.sourceContent ?? null, source_url: body.sourceUrl ?? null,
      ai_rationale: body.rationale ?? null, media_urls: mediaUrls,
    };
    let content: { id: string; brand_id: string; created_by: string; title: string; caption: string; media_urls: string[]; status: string };
    if (contentId) {
      // Read only: never reset a published/delayed content row before an atomic
      // reservation has confirmed that no destination has been attempted.
      const { data, error } = await db.from("content_items")
        .select("id,brand_id,created_by,title,caption,media_urls,status")
        .eq("id", contentId).eq("brand_id", brandId).maybeSingle();
      if (error) throw new Error(error.message);
      if (!data) return NextResponse.json({ error: "Content not found in this brand." }, { status: 404 });
      content = data;
    } else {
      // The same browser request keeps its UUID when the HTTP response times out.
      // A replay therefore reuses its content row instead of creating a second post.
      const { data, error } = await db.from("content_items").insert({
        brand_id: brandId, created_by: userId, ...contentFields, status: "draft",
        publish_request_key: idempotencyKey || null,
      }).select("*").maybeSingle();
      if (error?.code === "23505" && idempotencyKey) {
        const existing = await db.from("content_items")
          .select("*").eq("created_by", userId).eq("publish_request_key", idempotencyKey).maybeSingle();
        if (existing.error || !existing.data) {
          return NextResponse.json({ error: "This publishing request has already been received. Check the Library before retrying." }, { status: 409 });
        }
        if (existing.data.brand_id !== brandId || existing.data.title !== title ||
            existing.data.caption !== fullCaption ||
            JSON.stringify(existing.data.media_urls ?? []) !== JSON.stringify(mediaUrls)) {
          return NextResponse.json({ error: "This publishing request ID belongs to different content. Start a new draft to publish changes." }, { status: 409 });
        }
        content = existing.data;
      } else {
        if (error || !data) throw new Error(error?.message ?? "Unable to create content.");
        content = data;
      }
    }

    const { data: accounts, error: accountsError } = await db.from("social_accounts")
      .select("id,platform,provider_account_id,access_token_encrypted,refresh_token_encrypted,token_expires_at,refresh_token_expires_at,metadata,account_name,username,status")
      .eq("brand_id", brandId).in("id", socialAccountIds).eq("status", "connected");
    if (accountsError) throw new Error(accountsError.message);
    if (!accounts?.length) throw new Error("No selected connected destinations are available.");

    const allowedIds = new Set(accounts.map(a => a.id));
    if (accounts.length !== socialAccountIds.length) throw new Error("One or more selected destinations are no longer connected.");

    // Atomic, service-only reservation serializes concurrent Publish Now calls,
    // saves updated draft copy before targets exist when editing an existing draft,
    // and refuses to overwrite any prior or active destination.
    const admin = createAdminClient();
    const { data: targetRows, error: claimError } = contentId
      ? await admin.rpc("prepare_immediate_publishing_targets", {
          p_content_id: content.id,
          p_social_account_ids: socialAccountIds,
          p_content_fields: contentFields,
        })
      : await admin.rpc("claim_immediate_publishing_targets", {
          p_content_id: content.id,
          p_social_account_ids: socialAccountIds,
        });
    if (claimError) {
      if (claimError.code === "23505" || claimError.code === "23514") {
        return NextResponse.json({
          contentId: content.id,
          error: "This content has already been submitted to a publishing destination. Check its publishing results; use the dedicated recovery action only after confirming an unsuccessful post.",
          code: "PUBLISH_ALREADY_SUBMITTED",
        }, { status: 409 });
      }
      if (claimError.code === "22023") {
        return NextResponse.json({ error: "One or more selected destinations are no longer valid for this brand." }, { status: 409 });
      }
      throw new Error(claimError.message);
    }
    if (!targetRows || targetRows.length !== socialAccountIds.length) {
      throw new Error("Publishing reservation was not confirmed. Check the destination history before trying again.");
    }

    if (contentId) {
      content = { ...content, ...contentFields, status: "draft" };
    }

    const reservationKey = idempotencyKey || crypto.randomUUID();
    const targetIds = targetRows.map((t: { id: string }) => t.id);
    const reservation = await reserveWorkspacePublicationQuota({
      workspaceId: brand.workspace_id,
      targetIds,
      requestKey: reservationKey,
      ttlSeconds: 300,
    });
    if (!reservation.ok) {
      const blockedAt = new Date().toISOString();
      await admin
        .from("content_targets")
        .update({ status: "failed", last_error: reservation.message, updated_at: blockedAt })
        .in("id", targetIds)
        .eq("status", "publishing")
        .is("provider_post_id", null)
        .is("published_at", null);
      try {
        await reconcileContentPublishingState(content.id);
      } catch {
        // Non-blocking cleanup on reservation rejection.
      }
      return NextResponse.json(
        { contentId: content.id, error: reservation.message, code: reservation.code },
        { status: reservation.status },
      );
    }

    const results: Array<{ targetId: string; accountId: string; platform: string; accountName: string; status: "published" | "failed" | "uncertain"; providerPostId?: string | null; error?: string }> = [];
    try {
      for (const account of accounts) {
        const target = targetRows?.find((t: { id: string; social_account_id: string; attempt_count: number }) => t.social_account_id === account.id);
        if (!target || !allowedIds.has(account.id)) continue;
        if (!hasPublishHeadroom(startedAtMs)) {
          const budgetMessage = "Execution deadline reached before contacting this destination; no post was sent.";
          await db.from("content_targets")
            .update({ status: "failed", last_error: budgetMessage, updated_at: new Date().toISOString() })
            .eq("id", target.id).eq("status", "publishing").is("provider_post_id", null).is("published_at", null);
          results.push({
            targetId: target.id, accountId: account.id, platform: account.platform,
            accountName: account.account_name || account.username || "Account",
            status: "failed", error: budgetMessage,
          });
          continue;
        }
        try {
          const { error: attemptError } = await db.from("publishing_attempts")
            .insert({ content_target_id: target.id, status: "started" });
          if (attemptError) throw new Error("Could not record the publishing attempt. No provider request was sent.");
          const result = await publishToSocialAccount(
            account,
            { title: content.title, caption: content.caption, media_urls: mediaUrls },
            { deadlineMs },
          );
          const publishedAt = new Date().toISOString();
          let { error: targetWriteError } = await db.from("content_targets")
            .update({ status: "published", published_at: publishedAt, provider_post_id: result.providerPostId, last_error: null, updated_at: publishedAt })
            .eq("id", target.id)
            .eq("status", "publishing");
          if (targetWriteError) {
            ({ error: targetWriteError } = await db.from("content_targets")
              .update({ status: "published", published_at: publishedAt, provider_post_id: result.providerPostId, last_error: null, updated_at: publishedAt })
              .eq("id", target.id)
              .eq("status", "publishing"));
          }
          if (targetWriteError) throw new SocialPublishError(
            "Provider accepted the post but recording the result failed.", 503,
            { code: "PUBLISH_RESULT_NOT_SAVED", providerPostId: result.providerPostId },
          );
          await db.from("publishing_attempts").update({ status: "succeeded", provider_response: result.response }).eq("content_target_id", target.id).eq("status", "started");
          await resolveOperationalEvent("publishing-target:" + target.id);
          results.push({ targetId: target.id, accountId: account.id, platform: account.platform, accountName: account.account_name || account.username || "Account", status: "published", providerPostId: result.providerPostId });
        } catch (error) {
          const uncertain = isUncertainPublishFailure(error);
          const message = uncertain ? UNCONFIRMED_PUBLISHING_MESSAGE
            : error instanceof Error ? error.message : "Publishing failed.";
          const providerResponse = error instanceof SocialPublishError ? error.providerResponse : null;
          if (uncertain) {
            // Preserve 'publishing', never make an unknown outcome retryable.
            await db.from("content_targets")
              .update({ last_error: message, updated_at: new Date().toISOString() })
              .eq("id", target.id).eq("status", "publishing").is("provider_post_id", null).is("published_at", null);
          } else {
            await db.from("content_targets")
              .update({ status: "failed", last_error: message, updated_at: new Date().toISOString() })
              .eq("id", target.id).eq("status", "publishing").is("provider_post_id", null).is("published_at", null);
            await db.from("publishing_attempts")
              .update({ status: "failed", error_message: message, provider_response: providerResponse })
              .eq("content_target_id", target.id).eq("status", "started");
          }
          await recordOperationalEvent({
            dedupeKey: "publishing-target:" + target.id,
            category: "publishing",
            severity: uncertain ? "warning" : "error",
            source: "api/publishing/publish-now",
            summary: message,
            brandId,
            contentId: content.id,
            contentTargetId: target.id,
            socialAccountId: account.id,
            details: {
              platform: account.platform,
              providerResponse,
              attemptCount: target.attempt_count ?? 1,
              uncertain,
              nextStep: uncertain ? "Check the provider's post history before manual resolution. Do not blindly retry." : "Review the provider's explicit rejection before manual retry.",
            },
          });
          results.push({
            targetId: target.id, accountId: account.id, platform: account.platform,
            accountName: account.account_name || account.username || "Account",
            status: uncertain ? "uncertain" : "failed", error: message,
          });
        }
      }
    } finally {
      const anyActiveOrSucceeded = results.some((r) => r.status === "published" || r.status === "uncertain");
      await settleWorkspacePublicationQuota({
        workspaceId: brand.workspace_id,
        requestKey: reservationKey,
        state: anyActiveOrSucceeded ? "committed" : "released",
      });
    }

    const published = results.filter(r => r.status === "published").length;
    const failed = results.filter(r => r.status === "failed").length;
    const uncertain = results.filter(r => r.status === "uncertain").length;
    // Per-target results are authoritative. Do not label the parent fully
    // published after only one destination succeeds, and never write an
    // unsupported status that causes the successful provider result to vanish.
    const finalUpdate = {
      provider_post_ids: Object.fromEntries(results.filter(r => r.providerPostId).map(r => [r.accountId, r.providerPostId])),
    };
    const { error: adminStatusError } = await admin
      .from("content_items")
      .update(finalUpdate)
      .eq("id", content.id)
      .eq("brand_id", brandId);
    if (adminStatusError) {
      return NextResponse.json(
        { contentId: content.id, published, failed, uncertain, results, libraryStatusError: adminStatusError.message },
        { status: published > 0 ? 200 : 502 },
      );
    }

    let aggregateStatus: string | null = null;
    try {
      aggregateStatus = await reconcileContentPublishingState(content.id);
      await resolveOperationalEvent("content-state:" + content.id);
    } catch {
      // The external provider may already have published. Preserve target
      // outcomes and return a warning instead of retrying those posts.
      try {
        await recordOperationalEvent({
          dedupeKey: "content-state:" + content.id,
          category: "publishing",
          severity: "warning",
          source: "api/publishing/publish-now",
          summary: "Published destination outcomes were stored but the content summary could not be refreshed.",
          brandId,
          contentId: content.id,
        });
      } catch {
        // Never overwrite a successful social result due to observability.
      }
      return NextResponse.json({
        contentId: content.id, published, failed, uncertain, results,
        libraryStatusError: "Publishing destinations were processed, but content status reconciliation needs attention.",
      }, { status: published > 0 ? 200 : uncertain > 0 ? 202 : 502 });
    }

    if (published > 0 && userId) {
      // Publishing is a strong outcome signal. Keep logging best-effort so analytics
      // instrumentation can never turn a successful social publish into a failed request.
      await db.from("brandmind_learning_events").insert({
        brand_id: brandId,
        content_item_id: content.id,
        created_by: userId,
        event_type: "published",
        event_source: "publishing",
        metadata: {
          platform: "multi-platform",
          objective: typeof body.objective === "string" ? body.objective.slice(0, 120) : "unspecified",
          format: "social-post",
          publishedDestinations: published,
          failedDestinations: failed,
        },
      });
    }

    return NextResponse.json({ contentId: content.id, published, failed, uncertain, results, aggregateStatus }, { status: published > 0 ? 200 : uncertain > 0 ? 202 : 502 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Publish failed.";
    const signature = message
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 100) || "unknown";
    await recordOperationalEvent({
      dedupeKey: "publishing-request:" + signature,
      category: "publishing",
      severity: "error",
      source: "api/publishing/publish-now",
      summary: message,
    });
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
