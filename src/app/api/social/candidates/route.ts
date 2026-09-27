import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { encryptSocialToken, decryptSocialToken } from "@/lib/social/social-token-crypto";
import { saveSocialAccount } from "@/lib/social/social-account-persistence";

export async function GET(request: Request) {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  const brandId = new URL(request.url).searchParams.get("brandId");
  if (!userId || !brandId) return NextResponse.json({ error: "Authentication and brandId are required." }, { status: 401 });
  const { data, error } = await supabase.from("social_connection_candidates")
    .select("id,platform,provider_account_id,account_name,username,profile_url,metadata,expires_at")
    .eq("brand_id", brandId).eq("user_id", userId).is("selected_at", null).gt("expires_at", new Date().toISOString())
    .order("created_at", { ascending: false });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ candidates: data ?? [] });
}

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const { data: claims } = await supabase.auth.getClaims();
    const userId = claims?.claims?.sub;
    if (!userId) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    const body = await request.json();
    const ids = Array.isArray(body.candidateIds) ? body.candidateIds.filter((v: unknown): v is string => typeof v === "string") : [];
    if (!ids.length) return NextResponse.json({ error: "Select at least one account." }, { status: 400 });

    const { data: candidates, error } = await supabase.from("social_connection_candidates").select("*")
      .eq("user_id", userId).in("id", ids).is("selected_at", null);
    if (error) throw new Error(error.message);
    const selected = candidates ?? [];
    if (!selected.length) return NextResponse.json({ error: "No valid candidates found." }, { status: 404 });

    for (const candidate of selected) {
      const token = await decryptSocialToken(candidate.access_token_encrypted);

      if (candidate.platform === "facebook") {
        const verifyResponse = await fetch(
          `https://graph.facebook.com/v24.0/${encodeURIComponent(candidate.provider_account_id)}?fields=id,name&access_token=${encodeURIComponent(token)}`,
          { cache: "no-store" },
        );
        const verifyData = await verifyResponse.json().catch(() => ({}));
        if (!verifyResponse.ok || verifyData?.id !== candidate.provider_account_id) {
          const providerMessage =
            typeof verifyData?.error?.message === "string"
              ? verifyData.error.message
              : `Meta returned HTTP ${verifyResponse.status}.`;
          throw new Error(`Facebook Page verification failed: ${providerMessage}`);
        }
      }

      await saveSocialAccount({
        brandId: candidate.brand_id,
        platform: candidate.platform as "facebook" | "instagram",
        providerAccountId: candidate.provider_account_id,
        accountName: candidate.account_name,
        username: candidate.username,
        profileUrl: candidate.profile_url,
        accessToken: token,
        tokenExpiresAt: candidate.token_expires_at,
        scopes: candidate.scopes,
        metadata: candidate.metadata ?? {},
      });
    }
    await supabase.from("social_connection_candidates").update({ selected_at: new Date().toISOString() }).in("id", ids).eq("user_id", userId);
    return NextResponse.json({ connected: selected.length });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to connect selected accounts." }, { status: 500 });
  }
}
