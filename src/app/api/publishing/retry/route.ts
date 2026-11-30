import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getPublishingRecoveryGuidance } from "@/lib/publishing/recovery-guidance";
import { validatePublishingPreflight } from "@/lib/social/publishing-preflight";
import { inspectMediaForPlatform } from "@/lib/media/media-readiness";
import { reconcileContentPublishingState } from "@/lib/publishing/reconcile-content-state";
import { getRecordedRetryBlock } from "@/lib/publishing/uncertain-publish";
import { requireVerifiedStepUp } from "@/lib/auth/require-step-up";
import { checkWorkspacePublicationAllowance } from "@/lib/billing/entitlements";

export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: claims, error: authError } = await supabase.auth.getClaims();
  if (authError || !claims?.claims?.sub) {
    return NextResponse.json({ error: "Sign in to retry publishing." }, { status: 401 });
  }

  if (!(await requireVerifiedStepUp())) return NextResponse.json({error:"Complete two-factor verification before retrying.",code:"MFA_STEP_UP_REQUIRED"},{status:403});

  let body: { targetId?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "A valid targetId is required." }, { status: 400 });
  }

  const targetId = typeof body.targetId === "string" ? body.targetId.trim() : "";
  if (!targetId) {
    return NextResponse.json({ error: "A targetId is required." }, { status: 400 });
  }

  const { data: target, error: targetError } = await supabase
    .from("content_targets")
    .select("id,content_id,status,updated_at,last_error,provider_post_id,published_at,social_account_id,social_accounts(status,account_name,username,platform,token_expires_at,refresh_token_encrypted,refresh_token_expires_at)")
    .eq("id", targetId)
    .maybeSingle();

  if (targetError) {
    return NextResponse.json({ error: "Could not check this destination. Refresh and try again." }, { status: 500 });
  }
  if (!target) {
    return NextResponse.json({ error: "Publishing destination not found." }, { status: 404 });
  }

  const retryBlock=getRecordedRetryBlock({providerPostId:target.provider_post_id,publishedAt:target.published_at,lastError:target.last_error});
  if(retryBlock)return NextResponse.json({error:retryBlock,code:"PUBLICATION_VERIFICATION_REQUIRED"},{status:409});
  const rawAccount = Array.isArray(target.social_accounts)
    ? target.social_accounts[0]
    : target.social_accounts;
  const recovery = getPublishingRecoveryGuidance({
    targetStatus: target.status,
    targetUpdatedAt: target.updated_at,
    accountStatus: rawAccount?.status ?? null,
    tokenExpiresAt: rawAccount?.token_expires_at ?? null,
    hasRefreshToken: Boolean(rawAccount?.refresh_token_encrypted),
    refreshTokenExpiresAt: rawAccount?.refresh_token_expires_at ?? null,
  });

  if (recovery.action === "reconnect_account") {
    const accountLabel = rawAccount?.account_name || rawAccount?.username || rawAccount?.platform || "social account";
    return NextResponse.json({
      error: `Reconnect ${accountLabel} before retrying this post.`,
      recovery,
    }, { status: 409 });
  }

  if (recovery.action !== "retry_publish") {
    return NextResponse.json({
      error: recovery.reason,
      recovery,
    }, { status: 409 });
  }

  const { data: content, error: contentError } = await supabase
    .from("content_items")
    .select("id,caption,media_urls,brands(status,workspace_id)")
    .eq("id", target.content_id)
    .maybeSingle();
  if (contentError || !content) {
    return NextResponse.json({ error: "The post is no longer accessible." }, { status: 404 });
  }
  const joinedBrand = Array.isArray(content.brands) ? content.brands[0] : content.brands;
  const brandStatus = joinedBrand && typeof joinedBrand === "object" ? (joinedBrand as { status?: string | null }).status ?? null : null;
  const workspaceId = joinedBrand && typeof joinedBrand === "object" ? (joinedBrand as { workspace_id?: string | null }).workspace_id ?? null : null;
  if (brandStatus === "archived") {
    return NextResponse.json({ error: "Archived brands cannot retry publishing.", code: "BRAND_ARCHIVED" }, { status: 409 });
  }
  if (!workspaceId) {
    return NextResponse.json({ error: "Workspace allowance could not be verified for this brand." }, { status: 503 });
  }
  const publicationAllowance = await checkWorkspacePublicationAllowance(workspaceId, 1);
  if (!publicationAllowance.ok) {
    return NextResponse.json({
      error: publicationAllowance.message,
      code: publicationAllowance.code,
      used: publicationAllowance.used,
      limit: publicationAllowance.limit,
    }, { status: publicationAllowance.status });
  }
  const selectedMedia = Array.isArray(content.media_urls)
    ? content.media_urls.filter((value): value is string => typeof value === "string")
    : [];
  const validation = validatePublishingPreflight({
    platform: rawAccount?.platform ?? "",
    caption: content.caption ?? "",
    mediaUrls: selectedMedia,
  });
  if (!validation.valid) {
    return NextResponse.json({ error: validation.message, code: validation.code }, { status: 400 });
  }
  const readiness = await inspectMediaForPlatform({
    platform: rawAccount?.platform ?? "",
    mediaUrls: selectedMedia,
  });
  const blockedMedia = readiness.items.find((item) => item.status === "blocked");
  if (blockedMedia) {
    return NextResponse.json({ error: blockedMedia.message, code: blockedMedia.code }, { status: 400 });
  }

  const now = new Date().toISOString();
  const { data, error } = await supabase
    .from("content_targets")
    .update({
      status: "queued",
      scheduled_at: now,
      last_error: null,
      updated_at: now,
    })
    .eq("id", targetId)
    .eq("status", "failed")
    .eq("updated_at",target.updated_at)
    .is("provider_post_id",null)
    .is("published_at",null)
    .select("id")
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: "Could not queue this post. Refresh and try again." }, { status: 500 });
  }
  if (!data) {
    return NextResponse.json({ error: "This destination is no longer failed. Refresh to see its latest status." }, { status: 409 });
  }

  let summaryWarning: string | null = null;
  try {
    await reconcileContentPublishingState(target.content_id);
  } catch {
    summaryWarning = "Retry queued, but the content summary could not be updated.";
  }
  return NextResponse.json({
    queued: true,
    targetId: data.id,
    message: "Queued for automatic publishing. The worker checks every minute.",
    ...(summaryWarning ? { summaryWarning } : {}),
  });
}
