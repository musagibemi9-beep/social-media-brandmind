import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getActiveWorkspace, listMyWorkspacesAndBrands } from "@/lib/workspaces/workspace-service";

type CanvasBoard = {
  id: string;
  name: string;
  cards: unknown[];
  edges: unknown[];
};

async function getContext() {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (error || typeof userId !== "string" || !userId) {
    return { response: NextResponse.json({ error: "Authentication required." }, { status: 401 }) } as const;
  }

  const workspaces = await listMyWorkspacesAndBrands();
  const workspace = await getActiveWorkspace(workspaces);
  return { supabase, userId, workspace } as const;
}

function validBoards(value: unknown): value is CanvasBoard[] {
  if (!Array.isArray(value) || value.length < 1 || value.length > 100) return false;
  let totalCards = 0;
  for (const board of value) {
    if (!board || typeof board !== "object" || Array.isArray(board)) return false;
    const candidate = board as Record<string, unknown>;
    if (
      typeof candidate.id !== "string" || !candidate.id.trim() || candidate.id.length > 120 ||
      typeof candidate.name !== "string" || !candidate.name.trim() || candidate.name.length > 160 ||
      !Array.isArray(candidate.cards) || !Array.isArray(candidate.edges)
    ) return false;
    totalCards += candidate.cards.length;
    if (candidate.edges.length > 5000) return false;
  }
  return totalCards <= 2500;
}

export async function GET() {
  try {
    const context = await getContext();
    if ("response" in context) return context.response;
    const { supabase, userId, workspace } = context;

    if (workspace) {
      const { data, error } = await supabase
        .from("planning_workspace_canvas_states")
        .select("boards,updated_at")
        .eq("workspace_id", workspace.id)
        .maybeSingle();
      if (error) throw error;
      if (data) {
        return NextResponse.json({
          boards: data.boards,
          updatedAt: data.updated_at,
          scope: "workspace",
          workspaceId: workspace.id,
          workspaceName: workspace.name,
          userId,
        });
      }

      // One-time, non-destructive migration from the previous per-user cloud state.
      const { data: legacy, error: legacyError } = await supabase
        .from("planning_canvas_states")
        .select("boards,updated_at")
        .eq("user_id", userId)
        .maybeSingle();
      if (legacyError) throw legacyError;
      if (legacy && Array.isArray(legacy.boards) && legacy.boards.length) {
        // Insert only if the workspace has not been initialized by another member.
        // Never overwrite an existing shared board with a stale per-user legacy copy.
        const { error: seedError } = await supabase
          .from("planning_workspace_canvas_states")
          .insert({
            workspace_id: workspace.id,
            boards: legacy.boards,
            updated_by: userId,
          });
        if (seedError && seedError.code !== "23505") throw seedError;
        const { data: migrated, error: reloadError } = await supabase
          .from("planning_workspace_canvas_states")
          .select("boards,updated_at")
          .eq("workspace_id", workspace.id)
          .single();
        if (reloadError) throw reloadError;
        return NextResponse.json({
          boards: migrated.boards,
          updatedAt: migrated.updated_at,
          scope: "workspace",
          workspaceId: workspace.id,
          workspaceName: workspace.name,
          userId,
          migrated: !seedError,
        });
      }

      return NextResponse.json({
        boards: null,
        updatedAt: null,
        scope: "workspace",
        workspaceId: workspace.id,
        workspaceName: workspace.name,
        userId,
      });
    }

    // Preserve planning for a signed-in user who has not created a workspace yet.
    const { data, error } = await supabase
      .from("planning_canvas_states")
      .select("boards,updated_at")
      .eq("user_id", userId)
      .maybeSingle();
    if (error) throw error;
    return NextResponse.json({
      boards: data?.boards ?? null,
      updatedAt: data?.updated_at ?? null,
      scope: "user",
      workspaceId: null,
      workspaceName: null,
      userId,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to load Plan Studio.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  try {
    const context = await getContext();
    if ("response" in context) return context.response;
    const { supabase, userId, workspace } = context;
    const body = await request.json();
    if (!body || !validBoards(body.boards)) {
      return NextResponse.json({
        error: "Invalid canvas data. A backup must contain 1–100 boards, with no more than 2,500 cards.",
      }, { status: 400 });
    }
    if (JSON.stringify(body.boards).length > 5 * 1024 * 1024) {
      return NextResponse.json({ error: "Canvas data is too large to save. Export a backup and reduce its size." }, { status: 413 });
    }

    if (workspace) {
      const { data, error } = await supabase
        .from("planning_workspace_canvas_states")
        .upsert({
          workspace_id: workspace.id,
          boards: body.boards,
          updated_by: userId,
        }, { onConflict: "workspace_id" })
        .select("updated_at")
        .single();
      if (error) throw error;
      return NextResponse.json({
        saved: true,
        updatedAt: data.updated_at,
        scope: "workspace",
        workspaceId: workspace.id,
        workspaceName: workspace.name,
      });
    }

    const { data, error } = await supabase
      .from("planning_canvas_states")
      .upsert({
        user_id: userId,
        boards: body.boards,
        updated_at: new Date().toISOString(),
      }, { onConflict: "user_id" })
      .select("updated_at")
      .single();
    if (error) throw error;
    return NextResponse.json({
      saved: true,
      updatedAt: data.updated_at,
      scope: "user",
      workspaceId: null,
      workspaceName: null,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to save Plan Studio.";
    return NextResponse.json({ error: message }, { status: message.includes("Authentication") ? 401 : 500 });
  }
}
