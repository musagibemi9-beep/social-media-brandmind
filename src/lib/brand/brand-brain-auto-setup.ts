import { buildBrandContext } from "@/lib/brand/brand-context";
import { generateWithGemini } from "@/lib/ai/gemini-provider";

export interface BrandBrainAutoSetupResult {
  profile: Record<string, unknown>;
  identity: Record<string, unknown>;
  knowledge: Array<{ title: string; knowledgeType: string; content: string }>;
}

const PROFILE_STRING_FIELDS = [
  "mission",
  "vision",
  "audience",
  "positioning",
  "toneOfVoice",
] as const;

const PROFILE_ARRAY_FIELDS = [
  "values",
  "contentPillars",
  "preferredVocabulary",
  "prohibitedVocabulary",
] as const;

const IDENTITY_FIELDS = [
  "primaryColor",
  "secondaryColor",
  "accentColor",
  "backgroundColor",
  "textColor",
  "headingFont",
  "bodyFont",
  "visualStyle",
  "imageryRules",
  "logoRules",
] as const;

function asRecord(value: unknown): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return {};
  return value as Record<string, unknown>;
}

function normalizeString(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function normalizeStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.trim())
    .filter(Boolean);
}

export function normalizeBrandBrainAutoSetup(raw: unknown): BrandBrainAutoSetupResult {
  const root = asRecord(raw);
  const rawProfile = asRecord(root.profile);
  const rawIdentity = asRecord(root.identity);
  const rawKnowledge = Array.isArray(root.knowledge) ? root.knowledge : [];

  const profile: Record<string, unknown> = {};
  for (const field of PROFILE_STRING_FIELDS) profile[field] = normalizeString(rawProfile[field]);
  for (const field of PROFILE_ARRAY_FIELDS) profile[field] = normalizeStringArray(rawProfile[field]);

  const identity: Record<string, unknown> = {};
  for (const field of IDENTITY_FIELDS) identity[field] = normalizeString(rawIdentity[field]);

  const knowledge = rawKnowledge
    .map((item) => {
      const entry = asRecord(item);
      const title = normalizeString(entry.title);
      const knowledgeType = normalizeString(entry.knowledgeType);
      const content = normalizeString(entry.content);
      if (!title || !knowledgeType || !content) return null;
      return { title, knowledgeType, content };
    })
    .filter((item): item is { title: string; knowledgeType: string; content: string } => item !== null);

  return { profile, identity, knowledge };
}

export function formatBrandBrainAutoSetupValue(value: unknown): string {
  if (value === null || value === undefined || value === "") return "Not detected";
  if (Array.isArray(value)) {
    const values = value.filter((item): item is string => typeof item === "string" && item.trim());
    return values.length ? values.join(", ") : "Not detected";
  }
  if (typeof value === "object") {
    try {
      return JSON.stringify(value);
    } catch {
      return "Not detected";
    }
  }
  return String(value);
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
    return normalizeBrandBrainAutoSetup(JSON.parse(result.text) as unknown);
  } catch {
    throw new Error("AI returned invalid Brand Brain analysis.");
  }
}
