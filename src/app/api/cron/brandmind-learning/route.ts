import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { recordOperationalEvent, resolveOperationalEvent } from "@/lib/operations/monitoring";
import { markWorkerFailed, markWorkerStarted, markWorkerSucceeded } from "@/lib/operations/worker-heartbeats";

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
    const { data, error } = await client.rpc("verify_brandmind_learning_cron_token", {
      candidate_token: candidateToken,
    });
    return !error && data === true;
  } catch {
    return false;
  }
}

async function processLearning(request: Request) {
  if (!(await isAuthorizedScheduler(request))) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const startedAtMs = Date.now();
  await markWorkerStarted("learning-processor");
  try {
    const supabase = createAdminClient();
    // Processing, aggregation, and marking events complete happen in one database transaction.
    // If anything fails, PostgreSQL rolls back and the next scheduled run can retry safely.
    const { data, error } = await supabase.rpc("process_brandmind_learning_events", {
      batch_limit: 200,
    });
    if (error) throw error;
    await resolveOperationalEvent("worker:learning-processor");
    await markWorkerSucceeded("learning-processor", startedAtMs, data as Record<string, unknown>);
    return NextResponse.json({ ok: true, ...(data as Record<string, number>) });
  } catch (error) {
    const message = error instanceof Error
      ? error.message
      : "BrandMind learning cycle failed; pending events were retained for retry.";
    await markWorkerFailed("learning-processor", startedAtMs, message);
    await recordOperationalEvent({
      dedupeKey: "worker:learning-processor",
      category: "scheduler",
      severity: "critical",
      source: "api/cron/brandmind-learning",
      summary: message,
    });
    return NextResponse.json({
      error: "BrandMind learning cycle failed; pending events were retained for retry.",
    }, { status: 500 });
  }
}

export async function GET(request: Request) {
  return processLearning(request);
}

export async function POST(request: Request) {
  return processLearning(request);
}
