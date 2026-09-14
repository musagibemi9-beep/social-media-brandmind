export type BrandIdentityInput = {
  logoUrl?: string;
  primaryColor?: string;
  secondaryColor?: string;
  accentColor?: string;
  backgroundColor?: string;
  textColor?: string;
  headingFont?: string;
  bodyFont?: string;
  visualStyle?: string;
  imageryRules?: string;
  logoRules?: string;
};

export type ValidatedBrandIdentity = {
  logoUrl: string | null;
  primaryColor: string | null;
  secondaryColor: string | null;
  accentColor: string | null;
  backgroundColor: string | null;
  textColor: string | null;
  headingFont: string | null;
  bodyFont: string | null;
  visualStyle: string | null;
  imageryRules: string | null;
  logoRules: string | null;
};

const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;

function clean(value: string | undefined) {
  const trimmed = value?.trim() ?? "";
  return trimmed || null;
}

function cleanColor(value: string | undefined, label: string) {
  const normalized = clean(value);
  if (normalized && !HEX_COLOR.test(normalized)) {
    throw new Error(`${label} must be a 6-digit HEX color such as #005499.`);
  }
  return normalized;
}

export function validateBrandIdentity(
  input: BrandIdentityInput,
): ValidatedBrandIdentity {
  return {
    logoUrl: clean(input.logoUrl),
    primaryColor: cleanColor(input.primaryColor, "Primary color"),
    secondaryColor: cleanColor(input.secondaryColor, "Secondary color"),
    accentColor: cleanColor(input.accentColor, "Accent color"),
    backgroundColor: cleanColor(input.backgroundColor, "Background color"),
    textColor: cleanColor(input.textColor, "Text color"),
    headingFont: clean(input.headingFont),
    bodyFont: clean(input.bodyFont),
    visualStyle: clean(input.visualStyle),
    imageryRules: clean(input.imageryRules),
    logoRules: clean(input.logoRules),
  };
}
