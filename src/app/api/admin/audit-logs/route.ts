import { NextResponse } from "next/server";
import { requirePlatformAdmin } from "@/lib/admin/platform-admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };

export async function GET(request: Request) {
  const guard = await requirePlatformAdmin("view_audit_logs");
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error, code: guard.code }, { status: guard.status, headers });
  }

  const url = new URL(request.url);
  const action = url.searchParams.get("action")?.trim() || "";
  const workspaceId = url.searchParams.get("workspaceId")?.trim() || "";

  try {
    let query = guard.admin
      .from("arstar_admin_audit_logs")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(120);

    if (action) query = query.ilike("action", `%${action.slice(0, 60)}%`);
    if (/^[0-9a-f-]{36}$/i.test(workspaceId)) query = query.eq("workspace_id", workspaceId);

    const { data, error } = await query;
    if (error) throw error;
    return NextResponse.json({ logs: data ?? [] }, { headers });
  } catch {
    return NextResponse.json({ error: "Unable to load admin audit logs." }, { status: 503, headers });
  }
}
