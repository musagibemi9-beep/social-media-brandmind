import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  createAssistantRunPlan,
  listRecentAssistantRuns,
  transitionAssistantRun,
} from "@/lib/ai/assistant-governance";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };

async function verifyWorkspaceMember(workspaceId: string) {
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return { ok: false as const, status: 401, error: "Authentication required." };
  const { data: member } = await supabase
    .from("workspace_members")
    .select("workspace_id")
    .eq("workspace_id", workspaceId)
    .eq("user_id", user.id)
    .maybeSingle();
  if (!member) return { ok: false as const, status: 403, error: "Workspace access denied." };
  return { ok: true as const, userId: user.id };
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const workspaceId = url.searchParams.get("workspaceId") || "";
  if (!UUID_RE.test(workspaceId)) {
    return NextResponse.json({ error: "Valid workspaceId required." }, { status: 400, headers });
  }
  const member = await verifyWorkspaceMember(workspaceId);
  if (!member.ok) {
    return NextResponse.json({ error: member.error }, { status: member.status, headers });
  }
  const runs = await listRecentAssistantRuns(workspaceId, 20);
  return NextResponse.json({ runs }, { headers });
}

export async function POST(request: Request) {
  const requestOrigin = new URL(request.url).origin;
  const suppliedOrigin = request.headers.get("origin");
  if ((suppliedOrigin !== null && suppliedOrigin !== requestOrigin) || request.headers.get("sec-fetch-site") === "cross-site") {
    return NextResponse.json({ error: "Invalid origin." }, { status: 403, headers });
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400, headers });
  }

  const workspaceId = typeof body.workspaceId === "string" ? body.workspaceId : "";
  if (!UUID_RE.test(workspaceId)) {
    return NextResponse.json({ error: "Valid workspaceId required." }, { status: 400, headers });
  }
  const member = await verifyWorkspaceMember(workspaceId);
  if (!member.ok) {
    return NextResponse.json({ error: member.error }, { status: member.status, headers });
  }

  const mode = typeof body.mode === "string" ? body.mode : "plan";

  try {
    if (mode === "approve" || mode === "cancel" || mode === "retry") {
      const runId = typeof body.runId === "string" ? body.runId : "";
      if (!UUID_RE.test(runId)) {
        return NextResponse.json({ error: "Valid runId required." }, { status: 400, headers });
      }
      const updated = await transitionAssistantRun({
        workspaceId,
        userId: member.userId,
        runId,
        action: mode,
      });
      return NextResponse.json({ ok: true, run: updated }, { headers });
    }

    const actionName = typeof body.actionName === "string" && body.actionName.trim()
      ? body.actionName.trim()
      : "prepare_campaign_brief";
    const objective = typeof body.objective === "string" ? body.objective.trim() : "";
    if (objective.length < 5) {
      return NextResponse.json({ error: "Provide an objective of at least 5 characters." }, { status: 400, headers });
    }
    const scopes = Array.isArray(body.scopes)
      ? body.scopes.filter((s): s is string => typeof s === "string" && s.trim().length > 0).slice(0, 8)
      : ["read", "write:drafts"];
    const brandId = typeof body.brandId === "string" && UUID_RE.test(body.brandId) ? body.brandId : null;
    const idempotencyKey = typeof body.idempotencyKey === "string" ? body.idempotencyKey : null;

    const result = await createAssistantRunPlan({
      workspaceId,
      brandId,
      userId: member.userId,
      actionName,
      objective,
      scopes,
      idempotencyKey,
    });
    return NextResponse.json({ ok: true, ...result }, { status: result.idempotentHit ? 200 : 201, headers });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Assistant run operation failed.";
    const status = /denied|blocked|role|brand|entitlement|requires an active/i.test(message)
      ? 403
      : /allowance reached|limit reached/i.test(message)
        ? 429
        : 400;
    return NextResponse.json({ error: message }, { status, headers });
  }
}
