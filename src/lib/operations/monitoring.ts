import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";

export type OperationalEventCategory =
  | "publishing"
  | "analytics"
  | "learning"
  | "oauth"
  | "scheduler"
  | "database"
  | "system";

export type OperationalEventSeverity = "info" | "warning" | "error" | "critical";

import { sanitizeOperationalDetails } from "@/lib/operations/monitoring-sanitize";

export async function recordOperationalEvent(input: {
  dedupeKey: string;
  category: OperationalEventCategory;
  severity: OperationalEventSeverity;
  source: string;
  summary: string;
  workspaceId?: string | null;
  brandId?: string | null;
  contentId?: string | null;
  contentTargetId?: string | null;
  socialAccountId?: string | null;
  details?: Record<string, unknown> | null;
}): Promise<boolean> {
  try {
    const admin = createAdminClient();
    const now = new Date().toISOString();
    const dedupeKey = input.dedupeKey.trim().slice(0, 240);
    if (!dedupeKey) return false;

    const { data: existing, error: lookupError } = await admin
      .from("operational_events")
      .select("id,occurrences,first_seen_at")
      .eq("dedupe_key", dedupeKey)
      .maybeSingle();

    if (lookupError) return false;

    const payload = {
      dedupe_key: dedupeKey,
      category: input.category,
      severity: input.severity,
      status: "open",
      source: input.source.trim().slice(0, 160),
      workspace_id: input.workspaceId ?? null,
      brand_id: input.brandId ?? null,
      content_id: input.contentId ?? null,
      content_target_id: input.contentTargetId ?? null,
      social_account_id: input.socialAccountId ?? null,
      summary: input.summary.trim().slice(0, 500),
      details: sanitizeOperationalDetails(input.details),
      occurrences: Math.max(1, Number(existing?.occurrences ?? 0) + 1),
      first_seen_at: existing?.first_seen_at ?? now,
      last_seen_at: now,
      resolved_at: null,
      updated_at: now,
    };

    const { error } = await admin
      .from("operational_events")
      .upsert(payload, { onConflict: "dedupe_key" });

    return !error;
  } catch {
    return false;
  }
}

export async function resolveOperationalEvent(dedupeKey: string): Promise<boolean> {
  try {
    const admin = createAdminClient();
    const now = new Date().toISOString();
    const { error } = await admin
      .from("operational_events")
      .update({
        status: "resolved",
        resolved_at: now,
        updated_at: now,
      })
      .eq("dedupe_key", dedupeKey)
      .eq("status", "open");

    return !error;
  } catch {
    return false;
  }
}

export async function listOpenOperationalEvents(input: {
  brandIds?: string[];
  limit?: number;
}) {
  const admin = createAdminClient();
  const limit = Math.min(Math.max(Number(input.limit ?? 50), 1), 100);
  if (Array.isArray(input.brandIds) && input.brandIds.length === 0) return [];

  let query = admin
    .from("operational_events")
    .select("id,dedupe_key,category,severity,status,source,brand_id,content_id,content_target_id,social_account_id,summary,details,occurrences,first_seen_at,last_seen_at,updated_at")
    .eq("status", "open")
    .order("last_seen_at", { ascending: false })
    .limit(limit);

  if (Array.isArray(input.brandIds) && input.brandIds.length) {
    query = query.in("brand_id", input.brandIds);
  }

  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return data ?? [];
}
