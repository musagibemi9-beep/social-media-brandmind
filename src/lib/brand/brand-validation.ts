export interface BrandFormInput {
  name: string;
  websiteUrl: string;
  mission: string;
  vision: string;
  audience: string;
  positioning: string;
  toneOfVoice: string;
  values: string;
  contentPillars: string;
}

export interface ValidatedBrandInput {
  name: string;
  websiteUrl: string | null;
  mission: string | null;
  vision: string | null;
  audience: string | null;
  positioning: string | null;
  toneOfVoice: string | null;
  values: string[];
  contentPillars: string[];
}

function optionalText(value: string): string | null {
  const trimmed = value.trim();
  return trimmed.length ? trimmed : null;
}

function list(value: string): string[] {
  return value.split(",").map((item) => item.trim()).filter(Boolean);
}

export function validateBrandForm(input: BrandFormInput): ValidatedBrandInput {
  const name = input.name.trim();
  if (!name) throw new Error("Brand name is required.");

  const websiteUrl = optionalText(input.websiteUrl);
  if (websiteUrl) {
    try {
      new URL(websiteUrl);
    } catch {
      throw new Error("Website URL must be a valid URL.");
    }
  }

  return {
    name,
    websiteUrl,
    mission: optionalText(input.mission),
    vision: optionalText(input.vision),
    audience: optionalText(input.audience),
    positioning: optionalText(input.positioning),
    toneOfVoice: optionalText(input.toneOfVoice),
    values: list(input.values),
    contentPillars: list(input.contentPillars),
  };
}
