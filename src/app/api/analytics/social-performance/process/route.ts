import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { syncSocialPostPerformance } from "@/lib/analytics/social-performance";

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

  try {
    const result = await syncSocialPostPerformance({ limit: 20 });
    return NextResponse.json({
      ok: true,
      source: "scheduled-social-performance",
      ...result,
    }, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return NextResponse.json({
      error: error instanceof Error ? error.message : "Scheduled performance sync failed.",
    }, { status: 500 });
  }
}

export async function GET(request: Request) {
  return processAnalytics(request);
}

export async function POST(request: Request) {
  return processAnalytics(request);
}
