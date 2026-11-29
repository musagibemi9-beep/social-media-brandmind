import { createClient } from "@/lib/supabase/server";
import { buildProviderCapabilityMap, type ProviderCapability } from "./provider-capabilities";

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
