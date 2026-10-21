import type { BrandBrainAutoSetupResult } from "./brand-brain-auto-setup-types";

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

