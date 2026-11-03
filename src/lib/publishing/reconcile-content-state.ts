import { createAdminClient } from "@/lib/supabase/admin";

// Service-role RPC holds a row lock while computing the aggregate target state.
// Never call from a browser or treat one successful target as full success.
export async function reconcileContentPublishingState(contentId: string): Promise<string | null> {
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("reconcile_content_publishing_state", {
    p_content_id: contentId,
  });
  if (error) throw new Error("Content publishing status reconciliation failed: " + error.message);
  return typeof data === "string" ? data : null;
}
