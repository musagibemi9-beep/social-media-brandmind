import { buildBrandContext } from "@/lib/brand/brand-context";
import { generateWithGemini } from "@/lib/ai/gemini-provider";

export interface BrandBrainAutoSetupResult {
  profile: Record<string, unknown>;
  identity: Record<string, unknown>;
  knowledge: Array<{ title: string; knowledgeType: string; content: string }>;
}

export async function analyzeBrandForAutoSetup(brandId: string, sourceMaterial: string): Promise<BrandBrainAutoSetupResult> {
  const context = await buildBrandContext(brandId);
  const prompt = [
    "Analyze this brand and return ONLY valid JSON.",
    "Infer missing brand profile and visual identity from the supplied material. Preserve existing confirmed values unless the material strongly supports a better value.",
    "Return this exact shape: {profile:{mission,vision,audience,positioning,toneOfVoice,values,contentPillars,preferredVocabulary,prohibitedVocabulary},identity:{primaryColor,secondaryColor,accentColor,backgroundColor,textColor,headingFont,bodyFont,visualStyle,imageryRules,logoRules},knowledge:[{title,knowledgeType,content}]}",
    "Colors must be six-digit HEX values when confidently detected; otherwise null. Fonts must be named only when supported by evidence; otherwise null.",
    "Do not invent facts. Put useful supported facts into knowledge. Keep knowledge concise and source-grounded.",
    `Current brand context:\n${JSON.stringify(context)}`,
    `Material to analyze:\n${sourceMaterial}`,
  ].join("\n\n");
  const result = await generateWithGemini({
    systemInstruction: "You are BrandMind's brand intelligence analyst. Return strict JSON only. Never fabricate brand facts or visual details.",
    userPrompt: prompt,
  });
  try {
    const parsed = JSON.parse(result.text) as BrandBrainAutoSetupResult;
    return {
      profile: parsed.profile ?? {},
      identity: parsed.identity ?? {},
      knowledge: Array.isArray(parsed.knowledge) ? parsed.knowledge : [],
    };
  } catch {
    throw new Error("AI returned invalid Brand Brain analysis.");
  }
}
