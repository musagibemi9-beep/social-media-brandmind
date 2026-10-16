import { NextResponse } from "next/server";
import { buildBrandContext } from "@/lib/brand/brand-context";
import { runDecisionCycle } from "@/lib/ai/decision-loop";
import { getReasoningBackend } from "@/lib/ai/reasoning-backend";
import { getResearchBackend } from "@/lib/ai/research-backend";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: Request) {
  try {
    const body = await request.json() as { brandId?: string; goal?: string };
    if (typeof body.brandId !== "string" || !body.brandId.trim() ||
        typeof body.goal !== "string" || !body.goal.trim()) {
      return NextResponse.json({ error: "brandId and goal are required." }, { status: 400 });
    }
    if (body.goal.length > 4000) {
      return NextResponse.json({ error: "goal must be 4,000 characters or fewer." }, { status: 400 });
    }

    // Use the authenticated server client for all brand, knowledge and feedback
    // reads. buildBrandContext checks the signed-in user and RLS scopes the
    // requested brand; do not accept workspace identity from the request body.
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

    const result = await runDecisionCycle(
      { userRequest: body.goal.trim(), knownContext },
      getReasoningBackend(),
      getResearchBackend(),
    );

    return NextResponse.json({
      result: {
        status: result.status,
        assessment: result.assessment,
        evidence: result.evidence,
        researchPerformed: result.researchPerformed,
      },
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Intelligence assessment failed.";
    const status = message.includes("Authentication required") ? 401
      : message.includes("not configured") ? 503
        : message.includes("Brand not found") ? 404
          : 502;
    return NextResponse.json(
      { error: message },
      { status, headers: { "Cache-Control": "no-store" } },
    );
  }
}
