import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { recordOperationalEvent, resolveOperationalEvent } from "@/lib/operations/monitoring";
import { markWorkerFailed, markWorkerStarted, markWorkerSucceeded } from "@/lib/operations/worker-heartbeats";
import { syncSocialPostPerformance } from "@/lib/analytics/social-performance";
import { syncBlueskyProfileSnapshots } from "@/lib/analytics/profile-stats";

export const runtime = "nodejs";
export const maxDuration = 60;

async function isAuthorizedScheduler(request: Request) {
  const authorization = request.headers.get("authorization") ?? "";
  const cronSecret = process.env.CRON_SECRET;
  if (cronSecret && authorization === `Bearer ${cronSecret}`) return true;

  const candidateToken = authorization.startsWith("Bearer ")
    ? authorization.slice(7).trim()
    : "";
  if (!candidateToken) return false;

  try {
    const client = createAdminClient();
    const { data, error } = await client.rpc("verify_brandmind_analytics_cron_token", {
      candidate_token: candidateToken,
    });
    return !error && data === true;
  } catch {
    return false;
  }
}

async function processAnalytics(request: Request) {
  if (!(await isAuthorizedScheduler(request))) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const startedAtMs = Date.now();
  await markWorkerStarted("analytics-processor");
  try {
    const result = await syncSocialPostPerformance({ limit: 20 });
    const profileStats = await syncBlueskyProfileSnapshots();
    await resolveOperationalEvent("worker:analytics-processor");
    await markWorkerSucceeded("analytics-processor", startedAtMs, {
      attempted: result.attempted, synced: result.synced,
      failed: result.failed, unsupported: result.unsupported,
      profileSynced: profileStats.synced, profileFailed: profileStats.failed,
    });
    return NextResponse.json({
      ok: true,
      source: "scheduled-social-performance",
      ...result,
      profileStats,
    }, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Scheduled performance sync failed.";
    await markWorkerFailed("analytics-processor", startedAtMs, message);
    await recordOperationalEvent({
      dedupeKey: "worker:analytics-processor",
      category: "scheduler",
      severity: "critical",
      source: "api/analytics/social-performance/process",
      summary: message,
    });
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function GET(request: Request) {
  return processAnalytics(request);
}

export async function POST(request: Request) {
  return processAnalytics(request);
}
