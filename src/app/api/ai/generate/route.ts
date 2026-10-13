import { NextResponse } from "next/server";
import { buildBrandContext } from "@/lib/brand/brand-context";
import { getAiProvider, type ContentGenerationInput } from "@/lib/ai/ai-provider";
import { recordLearningEvent } from "@/lib/ai/learning-events";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as ContentGenerationInput & { brandId?: string };
    if (!body.brandId || !body.sourceContent?.trim()) {
      return NextResponse.json({ error: "brandId and sourceContent are required." }, { status: 400 });
    }

    const context = await buildBrandContext(body.brandId);
    const provider = getAiProvider();
    const result = await provider.generateContent({
      sourceTitle: body.sourceTitle,
      sourceContent: body.sourceContent,
      sourceUrl: body.sourceUrl,
      platform: body.platform,
      objective: body.objective,
      format: body.format,
    }, context);

    // Store only compact task metadata. Do not duplicate source text or generated captions in the learning log.
    await recordLearningEvent({
      brandId: context.brand.id,
      eventType: "generation",
      eventSource: "ai_workflow",
      metadata: {
        platform: body.platform ?? "unspecified",
        objective: body.objective ?? "unspecified",
        format: body.format ?? "unspecified",
      },
    });

    return NextResponse.json({ result });
  } catch (error) {
    const message = error instanceof Error ? error.message : "AI generation failed.";
    const status = message.includes("Authentication required") ? 401 : message.includes("not configured") ? 503 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
