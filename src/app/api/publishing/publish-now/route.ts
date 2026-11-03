import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { publishToSocialAccount, SocialPublishError } from "@/lib/social/social-publishing";
import { validatePublishingPreflight } from "@/lib/social/publishing-preflight";
import { recordOperationalEvent, resolveOperationalEvent } from "@/lib/operations/monitoring";
import { reconcileContentPublishingState } from "@/lib/publishing/reconcile-content-state";

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const mcpUserId = request.headers.get("x-brandmind-mcp-user-id");
    const mcpToken = request.headers.get("x-brandmind-mcp-internal-token");
    const isMcpRequest =
      Boolean(mcpUserId) &&
      Boolean(mcpToken) &&
      Boolean(process.env.BRANDMIND_MCP_DEV_TOKEN) &&
      mcpToken === process.env.BRANDMIND_MCP_DEV_TOKEN &&
      mcpUserId === process.env.BRANDMIND_MCP_USER_ID;

    let userId: string | null = null;
    let db = supabase;

    if (isMcpRequest) {
      userId = mcpUserId;
      db = createAdminClient();
    } else {
      const { data: claims, error: authError } = await supabase.auth.getClaims();
      userId = claims?.claims?.sub ?? null;
      if (authError || !userId) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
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
    if (!caption.trim()) return NextResponse.json({ error: "Caption is required." }, { status: 400 });
    if (mediaUrls.some((url: string) => !/^https?:\/\//i.test(url))) {
      return NextResponse.json({ error: "Media must be uploaded to permanent storage before publishing. Temporary browser blob URLs are not publishable." }, { status: 400 });
    }

    const { data: brand } = await db
      .from("brands")
      .select("id,workspace_id,workspaces!inner(owner_id)")
      .eq("id", brandId)
      .maybeSingle();
    const ownerId = brand?.workspaces && typeof brand.workspaces === "object" && !Array.isArray(brand.workspaces)
      ? (brand.workspaces as { owner_id?: string }).owner_id
      : undefined;
    if (!brand || ownerId !== userId) return NextResponse.json({ error: "Brand not found or access denied." }, { status: 404 });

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
    const contentId = typeof body.contentId === "string" ? body.contentId : null;
    let content;
    if (contentId) {
      const { data, error } = await db.from("content_items").update({
        brand_id: brandId, title, caption: fullCaption, hashtags, platform: "multi-platform", format: "social-post",
        objective: body.objective ?? null, source_content: body.sourceContent ?? null, source_url: body.sourceUrl ?? null,
        ai_rationale: body.rationale ?? null, media_urls: mediaUrls, status: "draft", published_at: null,
      }).eq("id", contentId).eq("created_by", userId).select("*").single();
      if (error || !data) throw new Error(error?.message || "Unable to update content.");
      content = data;
    } else {
      const { data, error } = await db.from("content_items").insert({
        brand_id: brandId, created_by: userId, title, caption: fullCaption, hashtags, platform: "multi-platform", format: "social-post",
        objective: body.objective ?? null, source_content: body.sourceContent ?? null, source_url: body.sourceUrl ?? null,
        ai_rationale: body.rationale ?? null, media_urls: mediaUrls, status: "draft",
      }).select("*").single();
      if (error || !data) throw new Error(error?.message || "Unable to create content.");
      content = data;
    }

    const { data: accounts, error: accountsError } = await db.from("social_accounts")
      .select("id,platform,provider_account_id,access_token_encrypted,refresh_token_encrypted,token_expires_at,refresh_token_expires_at,metadata,account_name,username,status")
      .eq("brand_id", brandId).in("id", socialAccountIds).eq("status", "connected");
    if (accountsError) throw new Error(accountsError.message);
    if (!accounts?.length) throw new Error("No selected connected destinations are available.");

    const allowedIds = new Set(accounts.map(a => a.id));
    if (accounts.length !== socialAccountIds.length) throw new Error("One or more selected destinations are no longer connected.");

    const targets = socialAccountIds.map((socialAccountId: string) => ({
      content_id: content.id,
      social_account_id: socialAccountId,
      status: "publishing",
      scheduled_at: null,
      attempt_count: 1,
    }));
    const { data: targetRows, error: targetError } = await db.from("content_targets").upsert(targets, { onConflict: "content_id,social_account_id" }).select("*");
    if (targetError) throw new Error(targetError.message);

    const results: Array<{ targetId: string; accountId: string; platform: string; accountName: string; status: "published" | "failed"; providerPostId?: string | null; error?: string }> = [];
    for (const account of accounts) {
      const target = targetRows?.find(t => t.social_account_id === account.id);
      if (!target || !allowedIds.has(account.id)) continue;
      await db.from("publishing_attempts").insert({ content_target_id: target.id, status: "started" });
      try {
        const result = await publishToSocialAccount(account, { title: content.title, caption: content.caption, media_urls: mediaUrls });
        const publishedAt = new Date().toISOString();
        await db.from("content_targets").update({ status: "published", published_at: publishedAt, provider_post_id: result.providerPostId, last_error: null, updated_at: publishedAt }).eq("id", target.id);
        await db.from("publishing_attempts").update({ status: "succeeded", provider_response: result.response }).eq("content_target_id", target.id).eq("status", "started");
        await resolveOperationalEvent("publishing-target:" + target.id);
        results.push({ targetId: target.id, accountId: account.id, platform: account.platform, accountName: account.account_name || account.username || "Account", status: "published", providerPostId: result.providerPostId });
      } catch (error) {
        const message = error instanceof Error ? error.message : "Publishing failed.";
        const providerResponse = error instanceof SocialPublishError ? error.providerResponse : null;
        await db.from("content_targets").update({ status: "failed", last_error: message, updated_at: new Date().toISOString() }).eq("id", target.id);
        await db.from("publishing_attempts").update({ status: "failed", error_message: message, provider_response: providerResponse }).eq("content_target_id", target.id).eq("status", "started");
        await recordOperationalEvent({
          dedupeKey: "publishing-target:" + target.id,
          category: "publishing",
          severity: "error",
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
          },
        });
        results.push({ targetId: target.id, accountId: account.id, platform: account.platform, accountName: account.account_name || account.username || "Account", status: "failed", error: message });
      }
    }

    const published = results.filter(r => r.status === "published").length;
    const failed = results.filter(r => r.status === "failed").length;
    // Per-target results are authoritative. Do not label the parent fully
    // published after only one destination succeeds, and never write an
    // unsupported status that causes the successful provider result to vanish.
    const finalUpdate = {
      provider_post_ids: Object.fromEntries(results.filter(r => r.providerPostId).map(r => [r.accountId, r.providerPostId])),
    };
    const { error: contentStatusError } = await db
      .from("content_items")
      .update(finalUpdate)
      .eq("id", content.id);

    // The post may already be published even if the user's RLS session cannot
    // persist the final library status. Ownership was verified above, so use
    // the service client only as a persistence fallback.
    if (contentStatusError) {
      const adminDb = createAdminClient();
      const { error: adminStatusError } = await adminDb
        .from("content_items")
        .update(finalUpdate)
        .eq("id", content.id)
        .eq("created_by", userId);
      if (adminStatusError) {
        return NextResponse.json(
          { contentId: content.id, published, failed, results, libraryStatusError: adminStatusError.message },
          { status: published > 0 ? 200 : 502 },
        );
      }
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
        contentId: content.id, published, failed, results,
        libraryStatusError: "Publishing destinations were processed, but content status reconciliation needs attention.",
      }, { status: published > 0 ? 200 : 502 });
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

    return NextResponse.json({ contentId: content.id, published, failed, results, aggregateStatus }, { status: published > 0 ? 200 : 502 });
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
