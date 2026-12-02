import {listLinkedInAdminPages} from "@/lib/social/linkedin-pages";
import {hasLinkedInPageScopes} from "@/lib/social/linkedin-pages-policy";
import {requireVerifiedStepUp} from "@/lib/auth/require-step-up";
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
    const brandId = typeof body.brandId === "string" ? body.brandId : "";
    if (!brandId) return NextResponse.json({ error: "brandId is required." }, { status: 400 });
    const ids = Array.isArray(body.candidateIds) ? body.candidateIds.filter((v: unknown): v is string => typeof v === "string") : [];
    if (!ids.length) return NextResponse.json({ error: "Select at least one account." }, { status: 400 });

    const { data: brand, error: brandError } = await supabase.from("brands")
      .select("workspace_id,status").eq("id", brandId).maybeSingle();
    if (brandError || !brand || brand.status === "archived") return NextResponse.json({ error: "Brand not found." }, { status: 404 });
    const { data: membership, error: membershipError } = await supabase.from("workspace_members")
      .select("workspace_id").eq("workspace_id", brand.workspace_id).eq("user_id", userId).maybeSingle();
    if (membershipError || !membership) return NextResponse.json({ error: "Brand access denied." }, { status: 403 });

    const { data: candidates, error } = await supabase.from("social_connection_candidates").select("*")
      .eq("user_id", userId).eq("brand_id", brandId).in("id", ids)
      .is("selected_at", null).gt("expires_at", new Date().toISOString());
    if (error) throw new Error(error.message);
    const selected = candidates ?? [];
    if (selected.length !== new Set(ids).size) return NextResponse.json({ error: "Some selected accounts are not available for this brand. Reload and try again." }, { status: 400 });

    if(selected.some(c=>c.platform==="linkedin")){
      if(process.env.LINKEDIN_PAGE_CONNECTIONS_ENABLED!=="true"||!(await requireVerifiedStepUp()))return NextResponse.json({error:"LinkedIn Page selection unavailable."},{status:403});
      const role=await supabase.from("workspace_members").select("role").eq("workspace_id",brand.workspace_id).eq("user_id",userId).maybeSingle();
      if(role.error||!["owner","admin"].includes(role.data?.role??""))return NextResponse.json({error:"Administrator access required."},{status:403});
      for(const c of selected.filter(c=>c.platform==="linkedin")){
        if(!hasLinkedInPageScopes(c.scopes)||!/^\d+$/.test(c.provider_account_id)||c.metadata?.authorUrn!=="urn:li:organization:"+c.provider_account_id||c.metadata?.accountType!=="organization")throw new Error("LinkedIn Page permission unavailable.");
        const token=await decryptSocialToken(c.access_token_encrypted);
        if(!(await listLinkedInAdminPages(token)).includes(c.provider_account_id))throw new Error("LinkedIn Page role no longer available.");
      }
    }
    for (const candidate of selected) {
      const token = await decryptSocialToken(candidate.access_token_encrypted);

      if (candidate.platform === "google_business") {
        if(!(candidate.provider_account_id.startsWith("locations/") && candidate.provider_account_id.split("/").length===2))throw new Error("Invalid Google Business location identifier.");
        const url=new URL("https://mybusinessbusinessinformation.googleapis.com/v1/"+candidate.provider_account_id);
        url.searchParams.set("readMask","name,title");
        const verify=await fetch(url,{headers:{Authorization:"Bearer "+token},cache:"no-store",signal:AbortSignal.timeout(12000)});
        const payload=await verify.json().catch(()=>({})) as {name?:string};
        if(!verify.ok||payload.name!==candidate.provider_account_id)throw new Error("This Google Business location is no longer accessible. Reconnect and select it again.");
        if(!candidate.refresh_token_encrypted)throw new Error("Google refresh authorization missing. Reconnect.");
      }
      if (candidate.platform === "facebook") {
        const verifyResponse = await fetch(
          `https://graph.facebook.com/v24.0/${encodeURIComponent(candidate.provider_account_id)}?fields=id,name&access_token=${encodeURIComponent(token)}`,
          { cache: "no-store", signal: AbortSignal.timeout(12000) },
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
        brandId,
        platform: candidate.platform as "facebook" | "instagram" | "google_business" | "linkedin",
        providerAccountId: candidate.provider_account_id,
        accountName: candidate.account_name,
        username: candidate.username,
        profileUrl: candidate.profile_url,
        accessToken: token,
        refreshToken:candidate.platform==="google_business"&&candidate.refresh_token_encrypted?await decryptSocialToken(candidate.refresh_token_encrypted):null,
        tokenExpiresAt: candidate.token_expires_at,
        scopes: candidate.scopes,
        metadata: candidate.metadata ?? {},
      });
    }
    await supabase.from("social_connection_candidates").update({ selected_at: new Date().toISOString() }).in("id", ids).eq("brand_id", brandId).eq("user_id", userId);
    return NextResponse.json({ connected: selected.length });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to connect selected accounts.";
    const status = /limit reached/i.test(message) ? 409 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
