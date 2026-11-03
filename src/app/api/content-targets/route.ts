import { NextResponse } from "next/server";
import { reconcileContentPublishingState } from "@/lib/publishing/reconcile-content-state";
import { createClient } from "@/lib/supabase/server";
import { validatePublishingPreflight } from "@/lib/social/publishing-preflight";
import { inspectMediaForPlatform } from "@/lib/media/media-readiness";
import { getPublishingAuthorizationHealth } from "@/lib/publishing/recovery-guidance";
import { validateScheduleResubmission } from "@/lib/publishing/schedule-resubmission-guard";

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

    const body = await request.json() as { contentId?: string; socialAccountIds?: unknown[]; scheduledAt?: string | null };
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
      .select("id,brand_id,caption,media_urls")
      .eq("id", contentId)
      .maybeSingle();
    if (contentLookupError) throw new Error(contentLookupError.message);
    if (!content) return NextResponse.json({ error: "Content not found or access denied." }, { status: 404 });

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

    // Do not upsert: a conflicting row may already be published or publishing.
    // Only queued rows can be moved; failed and uncertain targets require
    // the separate, auditable recovery path.
    const {data: existing, error: existingError} = await supabase
      .from("content_targets")
      .select("id,social_account_id,status")
      .eq("content_id",contentId)
      .in("social_account_id",accountIds);
    if(existingError)throw new Error(existingError.message);
    const validation=validateScheduleResubmission(accountIds,existing??[]);
    if(!validation.valid){
      return NextResponse.json({error:validation.message,code:validation.code},{status:409});
    }

    const existingByAccount=new Map((existing??[]).map(target=>[target.social_account_id,target]));
    const now=new Date().toISOString();
    const saved: unknown[]=[];
    for(const socialAccountId of accountIds){
      const previous=existingByAccount.get(socialAccountId);
      if(previous){
        // Conditional update prevents a concurrent worker from changing the
        // row to publishing before we reschedule it.
        const {data: moved,error:moveError}=await supabase
          .from("content_targets")
          .update({scheduled_at:scheduledAt,updated_at:now})
          .eq("id",previous.id).eq("status","queued").select("*").maybeSingle();
        if(moveError)throw new Error(moveError.message);
        if(!moved)return NextResponse.json({
          error:"A publishing worker changed this destination during scheduling. Refresh before retrying.",
          code:"TARGET_CHANGED",
        },{status:409});
        saved.push(moved);
      }else{
        // INSERT, never UPSERT: unique conflicts must fail closed rather than
        // overwrite a provider receipt if another request wins the race.
        const {data:created,error:createError}=await supabase.from("content_targets")
          .insert({content_id:contentId,social_account_id:socialAccountId,
            status:"queued",scheduled_at:scheduledAt,last_error:null,updated_at:now})
          .select("*").single();
        if(createError){
          if(createError.code==="23505")return NextResponse.json({
            error:"A destination was created concurrently. Refresh before retrying.",
            code:"TARGET_CHANGED",
          },{status:409});
          throw new Error(createError.message);
        }
        saved.push(created);
      }
    }

    const { error: updateError } = await supabase
      .from("content_items")
      .update({ status: scheduledAt ? "scheduled" : "draft", scheduled_at: scheduledAt })
      .eq("id", contentId)
      .eq("brand_id", content.brand_id);
    if (updateError) throw new Error(updateError.message);
    if (scheduledAt) await reconcileContentPublishingState(contentId);
    return NextResponse.json({ targets: saved }, { status: 201 });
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
      .select("id,content_id,status")
      .eq("id", targetId)
      .maybeSingle();
    if (lookupError) throw new Error(lookupError.message);
    if (!target) return NextResponse.json({ error: "Scheduled destination not found." }, { status: 404 });
    if (target.status === "published" || target.status === "publishing") {
      return NextResponse.json({ error: "Published or currently publishing posts cannot be removed from the calendar." }, { status: 409 });
    }

    const { error: deleteError } = await supabase.from("content_targets").delete().eq("id", targetId);
    if (deleteError) throw new Error(deleteError.message);

    const { data: remaining, error: remainingError } = await supabase
      .from("content_targets")
      .select("id,status")
      .eq("content_id", target.content_id);
    if (remainingError) throw new Error(remainingError.message);
    if (!(remaining ?? []).length) {
      await supabase.from("content_items").update({ status: "draft", scheduled_at: null }).eq("id", target.content_id);
    } else {
      await reconcileContentPublishingState(target.content_id);
    }
    return NextResponse.json({ success: true, contentId: target.content_id });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to remove scheduled post.";
    return NextResponse.json({ error: message, }, { status: message.includes("Authentication") ? 401 : 500 });
  }
}
