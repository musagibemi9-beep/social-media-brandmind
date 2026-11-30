import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getUserPreferencesForCurrentUser, upsertUserPreferences } from "@/lib/workspaces/preferences-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };

export async function GET() {
  const prefs = await getUserPreferencesForCurrentUser();
  if (!prefs) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401, headers });
  }
  return NextResponse.json({ preferences: prefs }, { headers });
}

export async function PUT(request: Request) {
  const requestOrigin = new URL(request.url).origin;
  const suppliedOrigin = request.headers.get("origin");
  if ((suppliedOrigin !== null && suppliedOrigin !== requestOrigin) || request.headers.get("sec-fetch-site") === "cross-site") {
    return NextResponse.json({ error: "Invalid origin." }, { status: 403, headers });
  }

  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401, headers });
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400, headers });
  }

  let workspaceId: string | null | undefined = undefined;
  if (typeof body.workspaceId === "string" && UUID_RE.test(body.workspaceId)) {
    const { data: member } = await supabase
      .from("workspace_members")
      .select("workspace_id")
      .eq("workspace_id", body.workspaceId)
      .eq("user_id", user.id)
      .maybeSingle();
    if (member?.workspace_id) workspaceId = member.workspace_id;
  }

  try {
    const saved = await upsertUserPreferences(user.id, {
      ...(workspaceId !== undefined ? { workspaceId } : {}),
      ...(body.role !== undefined ? { role: typeof body.role === "string" ? body.role : null } : {}),
      ...(body.businessCategory !== undefined ? { businessCategory: typeof body.businessCategory === "string" ? body.businessCategory : null } : {}),
      ...(body.objectives !== undefined ? { objectives: Array.isArray(body.objectives) ? body.objectives : [] } : {}),
      ...(body.challenges !== undefined ? { challenges: Array.isArray(body.challenges) ? body.challenges : [] } : {}),
      ...(body.existingTools !== undefined ? { existingTools: Array.isArray(body.existingTools) ? body.existingTools : [] } : {}),
      ...(body.targetPlatforms !== undefined ? { targetPlatforms: Array.isArray(body.targetPlatforms) ? body.targetPlatforms : [] } : {}),
      ...(body.experienceLevel !== undefined ? { experienceLevel: typeof body.experienceLevel === "string" ? body.experienceLevel : null } : {}),
      ...(body.preferredWorkflows !== undefined ? { preferredWorkflows: Array.isArray(body.preferredWorkflows) ? body.preferredWorkflows : [] } : {}),
      ...(body.automationPreference !== undefined ? { automationPreference: typeof body.automationPreference === "string" ? body.automationPreference : null } : {}),
      ...(body.pinnedToolIds !== undefined ? { pinnedToolIds: Array.isArray(body.pinnedToolIds) ? body.pinnedToolIds : [] } : {}),
      ...(body.hiddenToolIds !== undefined ? { hiddenToolIds: Array.isArray(body.hiddenToolIds) ? body.hiddenToolIds : [] } : {}),
      ...(body.toolOrderIds !== undefined ? { toolOrderIds: Array.isArray(body.toolOrderIds) ? body.toolOrderIds : [] } : {}),
      ...(body.cseOptOut !== undefined ? { cseOptOut: Boolean(body.cseOptOut) } : {}),
      ...(body.dismissedRecKeys !== undefined ? { dismissedRecKeys: Array.isArray(body.dismissedRecKeys) ? body.dismissedRecKeys : [] } : {}),
    });
    return NextResponse.json({ ok: true, preferences: saved }, { headers });
  } catch {
    return NextResponse.json({ error: "Unable to save preferences." }, { status: 503, headers });
  }
}
