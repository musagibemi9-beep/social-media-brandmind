import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return NextResponse.json({ error: "CRON_SECRET is not configured." }, { status: 503 });
  }
  if (request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  try {
    const supabase = createAdminClient();
    // Processing, aggregation, and marking events complete happen in one database transaction.
    // If anything fails, PostgreSQL rolls back and the next scheduled run can retry safely.
    const { data, error } = await supabase.rpc("process_brandmind_learning_events", {
      batch_limit: 200,
    });
    if (error) throw error;
    return NextResponse.json({ ok: true, ...(data as Record<string, number>) });
  } catch {
    return NextResponse.json({
      error: "BrandMind learning cycle failed; pending events were retained for retry.",
    }, { status: 500 });
  }
}
