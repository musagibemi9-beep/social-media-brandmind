import { NextResponse } from "next/server";
import { requirePlatformAdmin } from "@/lib/admin/platform-admin";
import { isSupportEmailDeliveryConfigured } from "@/lib/support/support-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };

export async function GET(request: Request) {
  const guard = await requirePlatformAdmin("view_support");
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error, code: guard.code }, { status: guard.status, headers });
  }

  const url = new URL(request.url);
  const status = url.searchParams.get("status")?.trim() || "";
  const priority = url.searchParams.get("priority")?.trim() || "";
  const category = url.searchParams.get("category")?.trim() || "";
  const unreadOnly = url.searchParams.get("unread") === "1";
  const q = url.searchParams.get("q")?.trim().toLowerCase().slice(0, 100) || "";

  try {
    let query = guard.admin
      .from("brandmind_support_requests")
      .select("id, ticket_number, user_id, contact_email, workspace_id, brand_id, category, subject, priority, status, assigned_to, assigned_to_email, first_admin_read_at, escalated_to, plan_tier_snapshot, csat_rating, first_response_at, resolved_at, created_at, updated_at, message")
      .order("created_at", { ascending: false })
      .limit(100);

    if (status && status !== "all") query = query.eq("status", status);
    if (priority && priority !== "all") query = query.eq("priority", priority);
    if (category && category !== "all") query = query.eq("category", category);
    if (unreadOnly) query = query.is("first_admin_read_at", null);

    const { data, error } = await query;
    if (error) throw error;

    const filtered = (data ?? []).filter((row) => {
      if (!q) return true;
      return [row.ticket_number, row.contact_email, row.subject, row.message, row.category]
        .some((field) => typeof field === "string" && field.toLowerCase().includes(q));
    });

    return NextResponse.json(
      {
        tickets: filtered,
        emailDeliveryConfigured: isSupportEmailDeliveryConfigured(),
      },
      { headers },
    );
  } catch {
    return NextResponse.json({ error: "Unable to load support queue." }, { status: 503, headers });
  }
}
