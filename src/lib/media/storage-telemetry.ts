import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

export type StorageTransferOp = "upload" | "download" | "signed_url" | "delete" | "backup_export";
export type StorageCacheStatus = "hit" | "miss" | "bypass" | "origin" | "unknown";
export type StorageDeliveryChannel = "public_object" | "signed_url" | "staging" | "backup_manifest" | "api_upload";

export async function recordStorageTransferEvent(input: {
  admin: SupabaseClient;
  workspaceId: string;
  brandId?: string | null;
  assetId?: string | null;
  operation: StorageTransferOp;
  bytesTransferred: number;
  cacheStatus?: StorageCacheStatus;
  deliveryChannel?: StorageDeliveryChannel;
}): Promise<void> {
  try {
    const bytes = Number.isFinite(input.bytesTransferred) && input.bytesTransferred >= 0
      ? Math.round(input.bytesTransferred)
      : 0;
    await input.admin.from("arstar_storage_transfer_events").insert({
      workspace_id: input.workspaceId,
      brand_id: input.brandId ?? null,
      asset_id: input.assetId ?? null,
      operation: input.operation,
      bytes_transferred: bytes,
      cache_status: input.cacheStatus ?? "origin",
      delivery_channel: input.deliveryChannel ?? "api_upload",
    });
  } catch {
    // Telemetry insertion must never break user media operations.
  }
}
