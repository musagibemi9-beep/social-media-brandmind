import { createClient } from "@/lib/supabase/server";

export type ProviderCapabilityStatus = "live" | "requires_payment" | "requires_review" | "pilot" | "disabled";

export type ProviderCapability = {
  platform: string;
  status: ProviderCapabilityStatus;
  publishing: boolean;
  analytics: boolean;
  note: string;
};

export const DEFAULT_PROVIDER_CAPABILITIES: readonly ProviderCapability[] = [
  { platform: "facebook", status: "live", publishing: true, analytics: true, note: "Pages publishing verified" },
  { platform: "instagram", status: "live", publishing: true, analytics: true, note: "Professional accounts; media rules enforced" },
  { platform: "linkedin", status: "live", publishing: true, analytics: true, note: "Personal profile publishing verified" },
  { platform: "bluesky", status: "live", publishing: true, analytics: true, note: "Text and images" },
  { platform: "x", status: "requires_payment", publishing: false, analytics: false, note: "X API returns 402: paid tier required. Disabled for publishing until funded." },
  { platform: "threads", status: "requires_review", publishing: false, analytics: false, note: "Meta app approval pending" },
  { platform: "tiktok", status: "requires_review", publishing: false, analytics: false, note: "Provider review pending" },
  { platform: "youtube", status: "pilot", publishing: false, analytics: true, note: "Private upload pilot only" },
  { platform: "pinterest", status: "disabled", publishing: false, analytics: false, note: "Schema only" },
  { platform: "google_business", status: "requires_review", publishing: false, analytics: false, note: "OAuth prepared; location selection pending" },
] as const;

export function buildProviderCapabilityMap(rows?: readonly ProviderCapability[] | null): Record<string, ProviderCapability> {
  const map: Record<string, ProviderCapability> = {};
  for (const item of DEFAULT_PROVIDER_CAPABILITIES) {
    map[item.platform] = item;
  }
  for (const row of rows ?? []) {
    if (row && typeof row.platform === "string" && row.platform) {
      map[row.platform] = {
        platform: row.platform,
        status: row.status,
        publishing: Boolean(row.publishing),
        analytics: Boolean(row.analytics),
        note: typeof row.note === "string" ? row.note : "",
      };
    }
  }
  return map;
}

export function capabilityBadgeText(cap: ProviderCapability | undefined): string {
  if (!cap) return "Planned";
  switch (cap.status) {
    case "live":
      return cap.publishing ? "Live publishing & insights" : "Connected";
    case "pilot":
      return "Private pilot";
    case "requires_payment":
      return "API tier paused";
    case "requires_review":
      return "Provider review pending";
    case "disabled":
      return "Not active yet";
  }
}

export async function loadProviderCapabilityMap(): Promise<Record<string, ProviderCapability>> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("arstar_provider_capabilities")
      .select("platform,status,publishing,analytics,note");
    if (error || !data?.length) return buildProviderCapabilityMap();
    return buildProviderCapabilityMap(data as ProviderCapability[]);
  } catch {
    return buildProviderCapabilityMap();
  }
}
