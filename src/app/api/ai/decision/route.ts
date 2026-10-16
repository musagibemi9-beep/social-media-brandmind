import { NextResponse } from "next/server";
import { buildBrandContext } from "@/lib/brand/brand-context";

export const runtime = "nodejs";
export const maxDuration = 30;

/**
 * Supplies authenticated, workspace-scoped brand context to the browser-local
 * reasoning worker. Language-model inference is never performed on this server.
 */
export async function POST(request: Request) {
  try {
    const body = await request.json() as { brandId?: string; mode?: string };
    if (typeof body.brandId !== "string" || !body.brandId.trim()) {
      return NextResponse.json({ error: "brandId is required." }, { status: 400 });
    }
    if (body.mode !== "context") {
      return NextResponse.json({
        error: "Server-side AI inference is disabled. Use the browser-local Intelligence Engine.",
      }, { status: 410 });
    }

    const brandContext = await buildBrandContext(body.brandId);
    const knownContext = {
      brand: brandContext.brand,
      identity: brandContext.identity,
      approvedKnowledge: brandContext.knowledge.map((item) => ({
        title: item.title,
        type: item.knowledgeType,
        content: item.content,
        sourceUrl: item.sourceUrl,
      })),
      learningProfile: brandContext.learningProfile ?? null,
      recentFeedback: brandContext.recentFeedback ?? [],
    };

    return NextResponse.json({ knownContext });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Brand context could not be loaded.";
    const status = message.includes("Authentication required") ? 401
      : message.includes("not configured") ? 503
        : message.includes("Brand not found") ? 404
          : 502;
    return NextResponse.json({ error: message }, { status });
  }
}
