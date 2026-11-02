import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { checkSocialAccountProviderHealth } from "@/lib/social/social-account-health";

export async function POST(
  request: Request,
  context: { params: Promise<{ accountId: string }> },
) {
  try {
    const brandId = new URL(request.url).searchParams.get("brandId");
    const { accountId } = await context.params;
    if (!brandId) return NextResponse.json({ error: "brandId is required." }, { status: 400 });

    const supabase = await createClient();
    const { data: claims, error: claimsError } = await supabase.auth.getClaims();
    const userId = claims?.claims?.sub;
    if (claimsError || !userId) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }

    const { data: brand, error: brandError } = await supabase
      .from("brands")
      .select("id,workspace_id")
      .eq("id", brandId)
      .maybeSingle();
    if (brandError || !brand) return NextResponse.json({ error: "Brand not found." }, { status: 404 });

    const { data: membership } = await supabase
      .from("workspace_members")
      .select("workspace_id")
      .eq("workspace_id", brand.workspace_id)
      .eq("user_id", userId)
      .maybeSingle();
    if (!membership) return NextResponse.json({ error: "Brand access denied." }, { status: 403 });

    const { data: account, error } = await supabase
      .from("social_accounts")
      .select("id,brand_id,platform,provider_account_id,access_token_encrypted,refresh_token_encrypted,token_expires_at,refresh_token_expires_at,status,account_name,username,scopes,metadata")
      .eq("id", accountId)
      .eq("brand_id", brandId)
      .maybeSingle();
    if (error || !account) return NextResponse.json({ error: "Social account not found." }, { status: 404 });

    const result = await checkSocialAccountProviderHealth(account);
    return NextResponse.json(result, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return NextResponse.json({
      error: error instanceof Error ? error.message : "Unable to check social account.",
    }, { status: 500 });
  }
}
