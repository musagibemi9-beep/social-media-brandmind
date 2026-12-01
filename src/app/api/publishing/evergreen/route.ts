import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireVerifiedStepUp } from "@/lib/auth/require-step-up";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

async function handleCancelEvergreen(request: Request) {
  if (
    request.headers.get("origin") !== new URL(request.url).origin ||
    request.headers.get("sec-fetch-site") === "cross-site"
  ) {
    return NextResponse.json({ error: "Invalid origin." }, { status: 403 });
  }

  const supabase = await createClient();
  const { data: claims, error: authError } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (authError || !userId) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  if (!(await requireVerifiedStepUp())) {
    return NextResponse.json(
      { error: "Complete two-factor verification before updating publishing automation.", code: "MFA_STEP_UP_REQUIRED" },
      { status: 403 },
    );
  }

  const url = new URL(request.url);
  let body: { contentId?: unknown; cancelQueuedTargets?: unknown } | null = null;
  if (request.method === "POST") {
    body = await request.json().catch(() => null);
  }

  const rawContentId =
    (typeof body?.contentId === "string" ? body.contentId.trim() : "") ||
    (url.searchParams.get("contentId")?.trim() ?? "");

  if (!UUID.test(rawContentId)) {
    return NextResponse.json({ error: "Valid contentId is required." }, { status: 400 });
  }

  const cancelQueuedTargets =
    typeof body?.cancelQueuedTargets === "boolean"
      ? body.cancelQueuedTargets
      : url.searchParams.get("cancelQueuedTargets") === "1" ||
        url.searchParams.get("cancelQueuedTargets") === "true";

  const admin = createAdminClient();
  const { data, error } = await admin.rpc("arstar_cancel_evergreen_automation", {
    p_content_id: rawContentId,
    p_actor_id: userId,
    p_cancel_queued_targets: cancelQueuedTargets,
  });

  if (error) {
    if (/PERMISSION_DENIED/i.test(error.message) || error.code === "42501") {
      return NextResponse.json(
        { error: "Only workspace owners and administrators can pause or cancel automation." },
        { status: 403 },
      );
    }
    if (/CONTENT_NOT_FOUND/i.test(error.message) || error.code === "P0002") {
      return NextResponse.json({ error: "Content post not found." }, { status: 404 });
    }
    if (/CONTENT_DELETE_BLOCKED|23514/.test(error.message + (error.code ?? ""))) {
      return NextResponse.json(
        { error: "An active publishing dispatch is running for this post. Resolve it before unqueueing targets." },
        { status: 409 },
      );
    }
    return NextResponse.json({ error: error.message || "Could not update evergreen automation." }, { status: 500 });
  }

  const payload = (data && typeof data === "object" ? data : {}) as {
    cancelled?: boolean;
    contentId?: string;
    rootContentId?: string;
    disabledItems?: number;
    removedQueuedTargets?: number;
  };

  return NextResponse.json({
    ok: true,
    cancelled: Boolean(payload.cancelled ?? true),
    contentId: payload.contentId ?? rawContentId,
    rootContentId: payload.rootContentId ?? rawContentId,
    disabledItems: payload.disabledItems ?? 0,
    removedQueuedTargets: payload.removedQueuedTargets ?? 0,
  });
}

export async function POST(request: Request) {
  return handleCancelEvergreen(request);
}

export async function DELETE(request: Request) {
  return handleCancelEvergreen(request);
}
