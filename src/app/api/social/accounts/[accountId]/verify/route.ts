import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { decryptSocialToken } from "@/lib/social/social-token-crypto";

export async function POST(request: Request, context: { params: Promise<{ accountId: string }> }) {
  try {
    const { accountId } = await context.params;
    const supabase = await createClient();
    const { data: claims } = await supabase.auth.getClaims();
    const userId = claims?.claims?.sub;
    if (!userId) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

    const { data: account, error } = await supabase
      .from("social_accounts")
      .select("id,platform,provider_account_id,access_token_encrypted,brand_id")
      .eq("id", accountId)
      .maybeSingle();
    if (error || !account) return NextResponse.json({ error: "Social account not found." }, { status: 404 });

    const { data: brand } = await supabase.from("brands").select("workspace_id").eq("id", account.brand_id).maybeSingle();
    const { data: membership } = await supabase.from("workspace_members").select("workspace_id").eq("workspace_id", brand?.workspace_id).eq("user_id", userId).maybeSingle();
    if (!membership) return NextResponse.json({ error: "Access denied." }, { status: 403 });
    if (!account.access_token_encrypted) return NextResponse.json({ error: "No stored access token." }, { status: 409 });

    const token = await decryptSocialToken(account.access_token_encrypted);
    if (account.platform === "facebook") {
      const permissionsResponse = await fetch("https://graph.facebook.com/v24.0/me/permissions?access_token=" + encodeURIComponent(token), { cache: "no-store", signal: AbortSignal.timeout(12000) });
      const permissionsData = await permissionsResponse.json().catch(() => ({}));
      const metaAuthRevoked = !permissionsResponse.ok && (permissionsResponse.status === 401 || permissionsData?.error?.code === 190);
      if (metaAuthRevoked) {
        const message = typeof permissionsData?.error?.message === "string" ? permissionsData.error.message : "Facebook authorization expired or was revoked.";
        await supabase.from("social_accounts").update({ status: "expired", last_error: message, updated_at: new Date().toISOString() }).eq("id", account.id);
        return NextResponse.json({ ok: false, platform: "facebook", error: message, needsReconnect: true }, { status: 409 });
      }
      const permissions = Array.isArray(permissionsData?.data) ? permissionsData.data : [];
      const granted = new Set(permissions.filter((item: unknown) => item && typeof item === "object" && (item as { status?: unknown }).status === "granted").map((item: unknown) => (item as { permission?: unknown }).permission).filter((value: unknown): value is string => typeof value === "string"));
      const missing = ["pages_read_engagement", "pages_manage_posts"].filter((permission) => !granted.has(permission));
      if (missing.length) {
        const message = "Facebook account connected, but publishing permissions are missing: " + missing.join(", ") + ". Reconnect Facebook after enabling these permissions in the Meta app configuration.";
        await supabase.from("social_accounts").update({ status: "expired", last_error: message, scopes: [...granted].sort(), updated_at: new Date().toISOString() }).eq("id", account.id);
        return NextResponse.json({ ok: false, platform: "facebook", error: message, permissions: [...granted], needsReconnect: true }, { status: 409 });
      }
      const endpoint = "https://graph.facebook.com/v24.0/" + encodeURIComponent(account.provider_account_id) + "?fields=id,name&access_token=" + encodeURIComponent(token);
      const response = await fetch(endpoint, { cache: "no-store", signal: AbortSignal.timeout(12000) });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || data?.id !== account.provider_account_id) {
        const message = typeof data?.error?.message === "string" ? data.error.message : "Meta returned HTTP " + response.status + ".";
        const nextStatus = response.status === 401 || data?.error?.code === 190 ? "expired" : "error";
        await supabase.from("social_accounts").update({ status: nextStatus, last_error: message, updated_at: new Date().toISOString() }).eq("id", account.id);
        return NextResponse.json({ error: "Facebook verification failed: " + message, needsReconnect: nextStatus === "expired" }, { status: nextStatus === "expired" ? 409 : 502 });
      }
      await supabase.from("social_accounts").update({ status: "connected", scopes: [...granted].sort(), last_error: null, updated_at: new Date().toISOString() }).eq("id", account.id);
      return NextResponse.json({ ok: true, platform: "facebook", accountName: data.name ?? null });
    }

    return NextResponse.json({ error: "Verification is not implemented for " + account.platform + "." }, { status: 400 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Connection verification failed." }, { status: 500 });
  }
}