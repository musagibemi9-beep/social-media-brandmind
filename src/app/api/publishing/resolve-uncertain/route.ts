import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { resolveOperationalEvent } from "@/lib/operations/monitoring";
import { validateManualPublishingResolution } from "@/lib/publishing/manual-recovery-validation";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: claims, error: authError } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (authError || !userId) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

  let input: { targetId?: string; resolution?: string; evidenceUrl?: string | null; explanation?: string; acknowledged?: boolean };
  try { input = await request.json(); }
  catch { return NextResponse.json({ error: "Invalid request." }, { status: 400 }); }
  const targetId = typeof input.targetId === "string" ? input.targetId : "";
  if (!UUID.test(targetId)) return NextResponse.json({ error: "Invalid publishing destination." }, { status: 400 });

  // Use the signed-in user's RLS session for the initial target lookup. The RPC
  // independently enforces owner/admin workspace role in the same transaction.
  const { data: target, error: lookupError } = await supabase.from("content_targets")
    .select("id,status,updated_at,social_accounts(platform)")
    .eq("id", targetId).maybeSingle();
  if (lookupError || !target) return NextResponse.json({ error: "Publishing destination not found." }, { status: 404 });
  const joined = target.social_accounts;
  const account = Array.isArray(joined) ? joined[0] : joined;
  const platform = account?.platform ?? "";
  const validation = validateManualPublishingResolution({
    platform,
    resolution: input.resolution ?? "",
    evidenceUrl: input.evidenceUrl,
    explanation: input.explanation,
    acknowledged: input.acknowledged === true,
  });
  if (!validation.valid) return NextResponse.json({ error: validation.error }, { status: 400 });

  const { data, error } = await createAdminClient().rpc("resolve_uncertain_publishing_target", {
    p_target_id: targetId,
    p_actor_id: userId,
    p_resolution: input.resolution,
    p_evidence_url: validation.evidenceUrl,
    p_explanation: validation.explanation,
  });
  if (error) {
    const status = error.code === "42501" ? 403 : error.code === "22023" ? 400 : error.code === "23514" ? 409 : 500;
    return NextResponse.json({
      error: status === 403 ? "Only workspace owners and admins can resolve publishing outcomes."
        : status === 409 ? "This attempt is not eligible for manual resolution. Refresh its status."
        : status === 400 ? "The provider evidence or verification details were rejected."
        : "Could not record the verified outcome. No new post has been sent.",
    }, { status });
  }
  // Logging resolution is best-effort; the DB function stored the immutable
  // audit record and reconciled parent status atomically.
  await Promise.allSettled([
    resolveOperationalEvent("publishing-target:" + targetId),
    resolveOperationalEvent("watchdog-target:" + targetId),
  ]);
  return NextResponse.json({ resolved: true, outcome: data });
}
