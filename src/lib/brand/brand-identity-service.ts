import { createClient } from "@/lib/supabase/server";
import {
  validateBrandIdentity,
  type BrandIdentityInput,
} from "./brand-identity-validation";

export async function getBrandIdentity(brandId: string) {
  const supabase = await createClient();
  const { data: claimsData, error: claimsError } = await supabase.auth.getClaims();

  if (claimsError || !claimsData?.claims?.sub) {
    throw new Error("Authentication required.");
  }

  const { data, error } = await supabase
    .from("brand_identity")
    .select("*")
    .eq("brand_id", brandId)
    .maybeSingle();

  if (error) throw new Error("Unable to load brand identity.");

  return data;
}

export async function upsertBrandIdentity(
  brandId: string,
  input: BrandIdentityInput,
) {
  const supabase = await createClient();
  const { data: claimsData, error: claimsError } = await supabase.auth.getClaims();

  if (claimsError || !claimsData?.claims?.sub) {
    throw new Error("Authentication required.");
  }

  const validated = validateBrandIdentity(input);

  const { data, error } = await supabase
    .from("brand_identity")
    .upsert(
      {
        brand_id: brandId,
        logo_url: validated.logoUrl,
        primary_color: validated.primaryColor,
        secondary_color: validated.secondaryColor,
        accent_color: validated.accentColor,
        background_color: validated.backgroundColor,
        text_color: validated.textColor,
        heading_font: validated.headingFont,
        body_font: validated.bodyFont,
        visual_style: validated.visualStyle,
        imagery_rules: validated.imageryRules,
        logo_rules: validated.logoRules,
      },
      { onConflict: "brand_id" },
    )
    .select()
    .single();

  if (error) throw new Error("Unable to save brand identity.");

  return data;
}
