import { NextResponse } from "next/server";
import { getLatestSocialPerformance, syncSocialPostPerformance } from "@/lib/analytics/social-performance";
import { getBlueskyFollowerTrends, syncBlueskyProfileSnapshots } from "@/lib/analytics/profile-stats";
import { createClient } from "@/lib/supabase/server";
import { getActiveWorkspace, listMyWorkspacesAndBrands } from "@/lib/workspaces/workspace-service";

async function scope() {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data?.claims?.sub) {
    return { response: NextResponse.json({ error: "Authentication required." }, { status: 401 }) } as const;
  }

  const workspaces = await listMyWorkspacesAndBrands();
  const workspace = await getActiveWorkspace(workspaces);
  const brandIds = (workspace?.brands ?? []).map((brand) => brand.id);
  return { workspace, brandIds } as const;
}

export async function GET(request: Request) {
  try {
    const context = await scope();
    if ("response" in context) return context.response;

    const url = new URL(request.url);
    const brandId = url.searchParams.get("brandId");
    const days = Math.min(Math.max(Number(url.searchParams.get("days") ?? 90), 1), 365);

    if (brandId && !context.brandIds.includes(brandId)) {
      return NextResponse.json({ error: "Brand is not in the active workspace." }, { status: 403 });
    }

    const scopedIds = brandId ? [brandId] : context.brandIds;
    const [performance, blueskyProfiles] = await Promise.all([
      getLatestSocialPerformance({ brandIds: scopedIds, days }),
      getBlueskyFollowerTrends({ brandIds: scopedIds, days }),
    ]);

    return NextResponse.json({
      workspaceId: context.workspace?.id ?? null,
      performance,
      blueskyProfiles,
    }, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return NextResponse.json({
      error: error instanceof Error ? error.message : "Unable to load social performance.",
    }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const context = await scope();
    if ("response" in context) return context.response;
    if (!context.brandIds.length) {
      return NextResponse.json({ error: "No brands are available in the active workspace." }, { status: 400 });
    }

    const body = await request.json().catch(() => ({})) as {
      brandId?: unknown;
      targetId?: unknown;
      socialAccountId?: unknown;
      limit?: unknown;
    };

    const brandId = typeof body.brandId === "string" ? body.brandId : null;
    if (brandId && !context.brandIds.includes(brandId)) {
      return NextResponse.json({ error: "Brand is not in the active workspace." }, { status: 403 });
    }

    const result = await syncSocialPostPerformance({
      brandIds: brandId ? [brandId] : context.brandIds,
      targetId: typeof body.targetId === "string" ? body.targetId : undefined,
      socialAccountId: typeof body.socialAccountId === "string" ? body.socialAccountId : undefined,
      limit: typeof body.limit === "number" ? body.limit : 40,
    });

    const profileStats = await syncBlueskyProfileSnapshots({
      brandIds: brandId ? [brandId] : context.brandIds,
    });
    return NextResponse.json({
      workspaceId: context.workspace?.id ?? null,
      ...result,
      profileStats,
    }, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return NextResponse.json({
      error: error instanceof Error ? error.message : "Unable to sync social performance.",
    }, { status: 500 });
  }
}
