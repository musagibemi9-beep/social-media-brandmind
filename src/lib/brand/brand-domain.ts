export type BrandStatus = "draft" | "active" | "archived";

export interface BrandProfile {
  id: string;
  workspaceId: string;
  name: string;
  slug: string;
  websiteUrl: string | null;
  mission: string | null;
  vision: string | null;
  values: string[];
  audience: string | null;
  positioning: string | null;
  toneOfVoice: string | null;
  preferredVocabulary: string[];
  prohibitedVocabulary: string[];
  contentPillars: string[];
  visualIdentity: Record<string, unknown>;
  status: BrandStatus;
}

export function slugifyBrandName(name: string): string {
  return name.trim().toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}
