import "server-only";

import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";

export const MEDIA_PUBLIC_BUCKET = "brandmind-media";

export type RegisterMediaAssetInput = {
  admin: SupabaseClient;
  brandId: string;
  userId: string;
  filename: string;
  mimeType: string;
  bytes: Uint8Array;
  width?: number | null;
  height?: number | null;
  source?: string;
};

export type RegisteredMediaAsset = {
  url: string;
  path: string;
  name: string;
  type: string;
  size: number;
  width: number | null;
  height: number | null;
  sha256: string;
  deduplicated: boolean;
  assetId: string | null;
};

export function sanitizeMediaFilename(filename: string, fallback = "media"): string {
  const cleaned = filename.trim().slice(0, 180).replace(/[^a-zA-Z0-9._-]/g, "-").replace(/^-+|-+$/g, "");
  return cleaned || fallback;
}

export function inferAssetType(mimeType: string): "image" | "video" | "other" {
  if (mimeType.startsWith("image/")) return "image";
  if (mimeType.startsWith("video/")) return "video";
  return "other";
}

export async function saveOrReuseBrandMediaAsset(input: RegisterMediaAssetInput): Promise<RegisteredMediaAsset> {
  const safeName = sanitizeMediaFilename(input.filename);
  const sha256 = createHash("sha256").update(input.bytes).digest("hex");
  const storage = input.admin.storage.from(MEDIA_PUBLIC_BUCKET);

  // Deduplicate exact binary matches within the same brand before writing another blob.
  try {
    const { data: existing } = await input.admin
      .from("brand_assets")
      .select("id,storage_path,mime_type,metadata")
      .eq("brand_id", input.brandId)
      .eq("metadata->>sha256", sha256)
      .limit(1)
      .maybeSingle();

    if (existing && typeof existing.storage_path === "string" && existing.storage_path.startsWith(input.brandId + "/")) {
      const folder = existing.storage_path.slice(0, existing.storage_path.lastIndexOf("/"));
      const file = existing.storage_path.slice(existing.storage_path.lastIndexOf("/") + 1);
      const { data: listed } = await storage.list(folder, { limit: 10, search: file });
      if ((listed ?? []).some((item) => item.name === file)) {
        const { data: pub } = storage.getPublicUrl(existing.storage_path);
        const existingMeta = existing.metadata && typeof existing.metadata === "object" && !Array.isArray(existing.metadata)
          ? existing.metadata as Record<string, unknown>
          : {};
        return {
          url: pub.publicUrl,
          path: existing.storage_path,
          name: safeName,
          type: input.mimeType,
          size: input.bytes.byteLength,
          width: typeof existingMeta.width === "number" ? existingMeta.width : (input.width ?? null),
          height: typeof existingMeta.height === "number" ? existingMeta.height : (input.height ?? null),
          sha256,
          deduplicated: true,
          assetId: typeof existing.id === "string" ? existing.id : null,
        };
      }
    }
  } catch {
    // Non-fatal: fall through to fresh upload if lookup fails.
  }

  const objectPath = `${input.brandId}/${input.userId}/${crypto.randomUUID()}-${safeName}`;
  const { error: uploadError } = await storage.upload(objectPath, input.bytes, {
    contentType: input.mimeType,
    upsert: false,
    cacheControl: "31536000",
  });
  if (uploadError) {
    throw new Error(uploadError.message);
  }

  const { data: pub } = storage.getPublicUrl(objectPath);
  let assetId: string | null = null;
  try {
    const { data: inserted } = await input.admin
      .from("brand_assets")
      .insert({
        brand_id: input.brandId,
        name: safeName,
        asset_type: inferAssetType(input.mimeType),
        storage_path: objectPath,
        mime_type: input.mimeType,
        metadata: {
          sha256,
          size: input.bytes.byteLength,
          width: input.width ?? null,
          height: input.height ?? null,
          source: input.source ?? "upload",
          publicUrl: pub.publicUrl,
        },
        created_by: input.userId,
      })
      .select("id")
      .maybeSingle();
    assetId = typeof inserted?.id === "string" ? inserted.id : null;
  } catch {
    // Keep uploads resilient even if asset catalog metadata write fails transiently.
  }

  return {
    url: pub.publicUrl,
    path: objectPath,
    name: safeName,
    type: input.mimeType,
    size: input.bytes.byteLength,
    width: input.width ?? null,
    height: input.height ?? null,
    sha256,
    deduplicated: false,
    assetId,
  };
}
