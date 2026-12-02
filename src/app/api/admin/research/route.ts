import { NextResponse } from "next/server";
import { requirePlatformAdmin } from "@/lib/admin/platform-admin";
import { getAdminCommercialResearchReport } from "@/lib/admin/commercial-research";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };

export async function GET() {
  const guard = await requirePlatformAdmin("view_overview");
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error, code: guard.code }, { status: guard.status, headers });
  }

  try {
    const report = await getAdminCommercialResearchReport();
    return NextResponse.json(report, { headers });
  } catch {
    return NextResponse.json(
      { error: "Unable to generate infrastructure economics and business validation metrics." },
      { status: 503, headers },
    );
  }
}
