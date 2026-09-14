import type { BrandContext } from "@/lib/brand/brand-context";

export function buildBrandContentPrompt(context: BrandContext, source: string, platform: string, objective: string): { systemInstruction: string; userPrompt: string } {
  const approvedKnowledge = context.knowledge.map((item) => `- ${item.title ?? "Untitled"}: ${item.content}`).join("\n");
  const systemInstruction = [
    "You are BrandMind's brand-grounded social content strategist.",
    "Use only the supplied approved brand context and source material as factual grounding.",
    "Do not invent claims, statistics, partnerships, products, achievements, quotations, or brand facts.",
    "Respect prohibited vocabulary and follow the brand voice and identity rules.",
    "If the source does not support a factual claim, omit it.",
  ].join(" ");
  const userPrompt = [
    `Brand: ${context.brand.name}`,
    `Mission: ${context.brand.mission ?? "Not provided"}`,
    `Vision: ${context.brand.vision ?? "Not provided"}`,
    `Audience: ${context.brand.audience ?? "Not provided"}`,
    `Positioning: ${context.brand.positioning ?? "Not provided"}`,
    `Tone: ${context.brand.toneOfVoice ?? "Not provided"}`,
    `Values: ${context.brand.values.join(", ") || "Not provided"}`,
    `Content pillars: ${context.brand.contentPillars.join(", ") || "Not provided"}`,
    `Preferred vocabulary: ${context.brand.preferredVocabulary.join(", ") || "Not provided"}`,
    `Prohibited vocabulary: ${context.brand.prohibitedVocabulary.join(", ") || "Not provided"}`,
    "Approved knowledge:",
    approvedKnowledge || "- None",
    `Source material:\n${source}`,
    `Target platform: ${platform}`,
    `Objective: ${objective}`,
    "Create one publication-ready draft. Return only the draft content, with a concise call to action when appropriate.",
  ].join("\n\n");
  return { systemInstruction, userPrompt };
}
