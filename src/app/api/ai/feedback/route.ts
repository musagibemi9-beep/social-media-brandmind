import { NextResponse } from "next/server";
import { recordLearningEvent } from "@/lib/ai/learning-events";
import { createClient } from "@/lib/supabase/server";
import { validateLearningEventInput } from "@/lib/ai/learning-events";

export async function POST(request: Request) {
  try {
    const body = validateLearningEventInput(await request.json());
    const supabase = await createClient();
    const { data, error } = await supabase.auth.getClaims();
    if (error || !data?.claims?.sub) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }

    const recorded = await recordLearningEvent({
      ...body,
      eventSource: "user_action",
    });
    if (!recorded) {
      return NextResponse.json({ error: "Unable to record feedback right now." }, { status: 503 });
    }

    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to record feedback.";
    const status = message.includes("required") || message.includes("Unsupported") ||
      message.includes("must be") || message.includes("rating") ? 400 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
