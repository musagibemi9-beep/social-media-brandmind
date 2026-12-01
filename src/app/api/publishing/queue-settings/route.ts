import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getActiveWorkspace, listMyWorkspacesAndBrands } from "@/lib/workspaces/workspace-service";
import { canUserPublishForBrand } from "@/lib/publishing/publish-now-authorization";
import { getPublishingAuthorizationHealth } from "@/lib/publishing/recovery-guidance";
import {
  DEFAULT_QUEUE_CONFIG,
  computeUpcomingSlots,
  isValidTimezone,
  normalizeSlotDays,
  normalizeSlotTimes,
} from "@/lib/publishing/queue-slots";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function GET(request: Request) {
  try {
    const supabase = await createClient();
    const { data: auth, error: authError } = await supabase.auth.getClaims();
    if (authError || !auth?.claims?.sub) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }

    const url = new URL(request.url);
    const requestedBrand = url.searchParams.get("brandId")?.trim() ?? "";
    const workspace = await getActiveWorkspace(await listMyWorkspacesAndBrands());
    const brands = (workspace?.brands ?? []).filter((b) => b.status !== "archived");
    const brand = requestedBrand
      ? brands.find((b) => b.id === requestedBrand) ?? null
      : brands[0] ?? null;

    if (!brand) {
      return NextResponse.json({ error: "Brand not found, archived, or inaccessible." }, { status: 404 });
    }

    const [{ data: row }, { data: queuedTargets }] = await Promise.all([
      supabase
        .from("arstar_brand_publishing_queues")
        .select("*")
        .eq("brand_id", brand.id)
        .maybeSingle(),
      supabase
        .from("content_targets")
        .select("scheduled_at, content_items!inner(brand_id)")
        .eq("content_items.brand_id", brand.id)
        .eq("status", "queued")
        .not("scheduled_at", "is", null)
        .limit(200),
    ]);

    const config = {
      timezone: row?.timezone ?? DEFAULT_QUEUE_CONFIG.timezone,
      slotDays: Array.isArray(row?.slot_days) ? row.slot_days : DEFAULT_QUEUE_CONFIG.slotDays,
      slotTimes: Array.isArray(row?.slot_times) ? row.slot_times : DEFAULT_QUEUE_CONFIG.slotTimes,
      defaultAccountIds: Array.isArray(row?.default_account_ids) ? row.default_account_ids : [],
      evergreenEnabled: Boolean(row?.evergreen_enabled ?? DEFAULT_QUEUE_CONFIG.evergreenEnabled),
      evergreenCooldownDays: row?.evergreen_cooldown_days ?? DEFAULT_QUEUE_CONFIG.evergreenCooldownDays,
      autoCrmFollowups: row?.auto_crm_followups ?? DEFAULT_QUEUE_CONFIG.autoCrmFollowups,
    };

    const existingScheduledIsos = (queuedTargets ?? []).map((t) => t.scheduled_at);
    const nextSlots = computeUpcomingSlots({ config, existingScheduledIsos, count: 4 });

    return NextResponse.json({ brandId: brand.id, config, nextSlots });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not load queue settings.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  try {
    if (
      request.headers.get("origin") !== new URL(request.url).origin ||
      request.headers.get("sec-fetch-site") === "cross-site"
    ) {
      return NextResponse.json({ error: "Invalid origin." }, { status: 403 });
    }

    const supabase = await createClient();
    const { data: auth, error: authError } = await supabase.auth.getClaims();
    const userId = auth?.claims?.sub;
    if (authError || !userId) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }

    const body = (await request.json().catch(() => null)) as {
      brandId?: string;
      timezone?: string;
      slotDays?: unknown;
      slotTimes?: unknown;
      defaultAccountIds?: unknown;
      evergreenEnabled?: boolean;
      evergreenCooldownDays?: number;
      autoCrmFollowups?: boolean;
    } | null;

    const brandId = typeof body?.brandId === "string" ? body.brandId.trim() : "";
    if (!UUID.test(brandId)) {
      return NextResponse.json({ error: "Select a valid brand." }, { status: 400 });
    }

    const { data: brand, error: brandErr } = await supabase
      .from("brands")
      .select("id,workspace_id,status,workspaces!inner(owner_id)")
      .eq("id", brandId)
      .maybeSingle();

    if (brandErr) throw new Error(brandErr.message);
    if (!brand) {
      return NextResponse.json({ error: "Brand not found or inaccessible." }, { status: 404 });
    }
    if (brand.status === "archived") {
      return NextResponse.json({ error: "Restore this archived brand before configuring automation rules." }, { status: 409 });
    }

    const joinedWs = Array.isArray(brand.workspaces) ? brand.workspaces[0] : brand.workspaces;
    const workspaceOwnerId = joinedWs && typeof joinedWs === "object"
      ? (joinedWs as { owner_id?: string | null }).owner_id ?? null
      : null;
    const { data: membership } = await supabase
      .from("workspace_members")
      .select("role")
      .eq("workspace_id", brand.workspace_id)
      .eq("user_id", userId)
      .maybeSingle();

    if (!canUserPublishForBrand({ userId, workspaceOwnerId, memberRole: membership?.role })) {
      return NextResponse.json(
        { error: "Only workspace owners and administrators can manage publishing queue rules." },
        { status: 403 },
      );
    }

    const timezone = typeof body?.timezone === "string" && isValidTimezone(body.timezone.trim())
      ? body.timezone.trim().slice(0, 64)
      : DEFAULT_QUEUE_CONFIG.timezone;
    const slotDays = normalizeSlotDays(body?.slotDays);
    const slotTimes = normalizeSlotTimes(body?.slotTimes);
    const cooldownRaw = Number(body?.evergreenCooldownDays);
    const evergreenCooldownDays = Number.isInteger(cooldownRaw) && cooldownRaw >= 7 && cooldownRaw <= 180
      ? cooldownRaw
      : DEFAULT_QUEUE_CONFIG.evergreenCooldownDays;

    const requestedAccountIds = Array.isArray(body?.defaultAccountIds)
      ? [...new Set(body.defaultAccountIds.filter((v): v is string => typeof v === "string" && UUID.test(v)))]
      : [];

    let verifiedAccountIds: string[] = [];
    if (requestedAccountIds.length) {
      const { data: ownedAccounts } = await supabase
        .from("social_accounts")
        .select("id,status,token_expires_at,refresh_token_encrypted,refresh_token_expires_at,metadata")
        .eq("brand_id", brandId)
        .in("id", requestedAccountIds);

      verifiedAccountIds = (ownedAccounts ?? [])
        .filter((account) => {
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
        })
        .map((a) => a.id);
    }

    const payload = {
      brand_id: brandId,
      timezone,
      slot_days: slotDays,
      slot_times: slotTimes,
      default_account_ids: verifiedAccountIds,
      evergreen_enabled: Boolean(body?.evergreenEnabled),
      evergreen_cooldown_days: evergreenCooldownDays,
      auto_crm_followups: body?.autoCrmFollowups ?? true,
      updated_by: userId,
    };

    const { data: saved, error } = await supabase
      .from("arstar_brand_publishing_queues")
      .upsert(payload, { onConflict: "brand_id" })
      .select("*")
      .single();

    if (error) {
      if (error.code === "42501") {
        return NextResponse.json(
          { error: "Only workspace owners and administrators can manage publishing queue rules." },
          { status: 403 },
        );
      }
      throw new Error(error.message);
    }

    const { data: queuedTargets } = await supabase
      .from("content_targets")
      .select("scheduled_at, content_items!inner(brand_id)")
      .eq("content_items.brand_id", brandId)
      .eq("status", "queued")
      .not("scheduled_at", "is", null)
      .limit(200);

    const nextSlots = computeUpcomingSlots({
      config: {
        timezone: saved.timezone,
        slotDays: saved.slot_days,
        slotTimes: saved.slot_times,
      },
      existingScheduledIsos: (queuedTargets ?? []).map((t) => t.scheduled_at),
      count: 4,
    });

    return NextResponse.json({
      brandId,
      config: {
        timezone: saved.timezone,
        slotDays: saved.slot_days,
        slotTimes: saved.slot_times,
        defaultAccountIds: saved.default_account_ids ?? [],
        evergreenEnabled: saved.evergreen_enabled,
        evergreenCooldownDays: saved.evergreen_cooldown_days,
        autoCrmFollowups: saved.auto_crm_followups,
      },
      nextSlots,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not save queue settings.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
