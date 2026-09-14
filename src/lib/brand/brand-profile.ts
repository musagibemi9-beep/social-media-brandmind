export interface BrandProfile {
  name: string;
  mission: string | null;
  vision: string | null;
  values: string[];
  audience: string | null;
  positioning: string | null;
  toneOfVoice: string | null;
  preferredVocabulary: string[];
  prohibitedVocabulary: string[];
  contentPillars: string[];
}
