import "server-only";
import { getSupabasePublicEnv } from "@/lib/supabase/env";

export type GoogleSignInStatus = "enabled" | "disabled" | "unknown";

export type AuthProviderCapabilities = {
  google: GoogleSignInStatus;
  phone: GoogleSignInStatus;
  email: GoogleSignInStatus;
};

/** Read public Supabase Auth provider capabilities, never credentials or admin secrets. */
export async function authProviderCapabilities(): Promise<AuthProviderCapabilities> {
  try {
    const { url, publishableKey } = getSupabasePublicEnv();
    const response = await fetch(url.replace(/\/$/, "") + "/auth/v1/settings", {
      headers: { apikey: publishableKey },
      cache: "no-store",
      signal: AbortSignal.timeout(3000),
    });
    if (!response.ok) return { google: "unknown", phone: "unknown", email: "unknown" };
    const settings = await response.json();
    const external = settings?.external ?? {};
    return {
      google: external.google === true ? "enabled" : external.google === false ? "disabled" : "unknown",
      phone: external.phone === true ? "enabled" : external.phone === false ? "disabled" : "unknown",
      email: external.email === true ? "enabled" : external.email === false ? "disabled" : "unknown",
    };
  } catch {
    return { google: "unknown", phone: "unknown", email: "unknown" };
  }
}

export async function googleSignInStatus(): Promise<GoogleSignInStatus> {
  const caps = await authProviderCapabilities();
  return caps.google;
}
