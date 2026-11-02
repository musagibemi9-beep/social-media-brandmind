import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type CheckResult = {
  ok: boolean;
  error?: string;
};

async function checkTable(table: string, column = "id"): Promise<CheckResult> {
  try {
    const admin = createAdminClient();
    const { error } = await admin.from(table).select(column, { head: true, count: "exact" }).limit(1);
    if (error) return { ok: false, error: error.message.slice(0, 200) };
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message.slice(0, 200) : "Database check failed.",
    };
  }
}

export async function GET() {
  const startedAt = Date.now();
  const checks = {
    brands: await checkTable("brands"),
    content: await checkTable("content_items"),
    socialAccounts: await checkTable("social_accounts"),
    learning: await checkTable("brandmind_learning_profiles", "brand_id"),
    analytics: await checkTable("social_post_metrics"),
    operationalEvents: await checkTable("operational_events"),
  };

  const healthy = Object.values(checks).every((check) => check.ok);
  const admin = createAdminClient();
  const { data: incidents } = await admin
    .from("operational_events")
    .select("severity,last_seen_at")
    .eq("status", "open")
    .order("last_seen_at", { ascending: false })
    .limit(100);

  const incidentSummary = {
    open: incidents?.length ?? 0,
    critical: (incidents ?? []).filter((item) => item.severity === "critical").length,
    error: (incidents ?? []).filter((item) => item.severity === "error").length,
    warning: (incidents ?? []).filter((item) => item.severity === "warning").length,
    latestAt: incidents?.[0]?.last_seen_at ?? null,
  };

  const commit = process.env.VERCEL_GIT_COMMIT_SHA ?? process.env.GITHUB_SHA ?? null;

  return NextResponse.json({
    status: healthy ? "healthy" : "degraded",
    service: "brandmind",
    environment: process.env.VERCEL_ENV ?? process.env.NODE_ENV ?? "unknown",
    commit,
    checks: Object.fromEntries(
      Object.entries(checks).map(([name, check]) => [
        name,
        check.ok ? { ok: true } : { ok: false, error: check.error },
      ]),
    ),
    incidents: incidentSummary,
    responseTimeMs: Date.now() - startedAt,
    checkedAt: new Date().toISOString(),
  }, {
    status: healthy ? 200 : 503,
    headers: {
      "Cache-Control": "no-store, max-age=0",
    },
  });
}
