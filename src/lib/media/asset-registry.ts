import "server-only";

import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { checkWorkspaceStorageAllowance, StorageQuotaError } from "@/lib/billing/workspace-usage";

export const MEDIA_PUBLIC_BUCKET = "brandmind-media";

export type StorageAllowanceCheck = (
  incomingBytes: number,
  options?: { excludeBytes?: number },
) => Promise<{ ok: true } | { ok: false; status: 413 | 503; reason: "limit_reached" | "accounting_unavailable"; message: string }>;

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
  workspaceId?: string;
  stagedBytesToExclude?: number;
  checkCapacity?: StorageAllowanceCheck;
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

export type DeleteMediaAssetResult =
  | { deleted: true; assetId: string; path: string | null; storageRemoved: boolean }
  | {
      deleted: false;
      status: 404 | 409;
      reason: "NOT_FOUND" | "ASSET_IN_USE";
      message: string;
      referenceCount?: number;
      references?: Array<{ type: "content" | "design" | "link_page" | "brand_identity"; id: string; label: string }>;
    };

const MIME_EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/avif": "avif",
  "video/mp4": "mp4",
  "video/quicktime": "mov",
  "video/webm": "webm",
};

const inFlightDedups = new Map<string, Promise<RegisteredMediaAsset>>();
const workspaceQueues = new Map<string, Promise<unknown>>();

async function withWorkspaceMediaLock<T>(lockKey: string, task: () => Promise<T>): Promise<T> {
  const previous = workspaceQueues.get(lockKey) ?? Promise.resolve();
  let release!: () => void;
  const current = new Promise<void>((resolve) => {
    release = resolve;
  });
  const chained = previous.catch(() => undefined).then(() => current);
  workspaceQueues.set(lockKey, chained);

  await previous.catch(() => undefined);
  try {
    return await task();
  } finally {
    release();
    if (workspaceQueues.get(lockKey) === chained) {
      workspaceQueues.delete(lockKey);
    }
  }
}

export function sanitizeMediaFilename(filename: string, fallback = "media"): string {
  const cleaned = filename.trim().slice(0, 180).replace(/[^a-zA-Z0-9._-]/g, "-").replace(/^-+|-+$/g, "");
  return cleaned || fallback;
}

export function inferAssetType(mimeType: string): "image" | "video" | "other" {
  if (mimeType.startsWith("image/")) return "image";
  if (mimeType.startsWith("video/")) return "video";
  return "other";
}

function extensionForAsset(mimeType: string, safeName: string): string {
  const known = MIME_EXTENSIONS[mimeType.toLowerCase()];
  if (known) return known;
  const dot = safeName.lastIndexOf(".");
  if (dot > 0 && dot < safeName.length - 1) {
    const ext = safeName.slice(dot + 1).toLowerCase().replace(/[^a-z0-9]/g, "");
    if (ext) return ext.slice(0, 8);
  }
  return "bin";
}

function isStorageDuplicateError(error: { message?: string; statusCode?: string | number } | null | undefined): boolean {
  if (!error) return false;
  if (String(error.statusCode ?? "") === "409") return true;
  return /already exists|duplicate|409/i.test(error.message ?? "");
}

function isDbUniqueViolation(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  return error.code === "23505" || /duplicate key|unique constraint/i.test(error.message ?? "");
}

async function storageObjectExists(
  storage: ReturnType<SupabaseClient["storage"]["from"]>,
  objectPath: string,
): Promise<boolean> {
  const slash = objectPath.lastIndexOf("/");
  if (slash <= 0) return false;
  const folder = objectPath.slice(0, slash);
  const file = objectPath.slice(slash + 1);
  const { data: listed, error } = await storage.list(folder, { limit: 10, search: file });
  if (error) return false;
  return (listed ?? []).some((item) => item.name === file);
}

async function findExistingAssetBySha256(
  input: RegisterMediaAssetInput,
  sha256: string,
  safeName: string,
  storage: ReturnType<SupabaseClient["storage"]["from"]>,
): Promise<RegisteredMediaAsset | null> {
  const { data: existing, error } = await input.admin
    .from("brand_assets")
    .select("id,storage_path,mime_type,metadata")
    .eq("brand_id", input.brandId)
    .eq("metadata->>sha256", sha256)
    .limit(1)
    .maybeSingle();

  if (error || !existing || typeof existing.storage_path !== "string" || !existing.storage_path.startsWith(input.brandId + "/")) {
    return null;
  }

  const exists = await storageObjectExists(storage, existing.storage_path);
  if (!exists) return null;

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

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function runSaveOrReuseBrandMediaAsset(input: RegisterMediaAssetInput): Promise<RegisteredMediaAsset> {
  const safeName = sanitizeMediaFilename(input.filename);
  const sha256 = createHash("sha256").update(input.bytes).digest("hex");
  const storage = input.admin.storage.from(MEDIA_PUBLIC_BUCKET);
  const capacityCheck: StorageAllowanceCheck | null = input.checkCapacity
    ?? (input.workspaceId
      ? (bytes, opts) => checkWorkspaceStorageAllowance(input.workspaceId!, bytes, opts)
      : null);
  const excludeBytes = input.stagedBytesToExclude ?? 0;

  // Step 1: Fast path for exact SHA-256 deduplication within this brand (zero net new bytes).
  const initialHit = await findExistingAssetBySha256(input, sha256, safeName, storage);
  if (initialHit) return initialHit;

  // Step 2: Check capacity strictly before uploading a net-new storage blob.
  if (capacityCheck) {
    const precheck = await capacityCheck(input.bytes.byteLength, { excludeBytes });
    if (!precheck.ok) {
      throw new StorageQuotaError(precheck.message, precheck.status, precheck.reason);
    }
  }

  // Step 3: Upload to a canonical content-addressed path with upsert:false so concurrent
  // uploads across processes cannot create duplicate blobs in storage.objects.
  const ext = extensionForAsset(input.mimeType, safeName);
  const canonicalPath = `${input.brandId}/sha256/${sha256}.${ext}`;
  const { error: uploadError } = await storage.upload(canonicalPath, input.bytes, {
    contentType: input.mimeType,
    upsert: false,
    cacheControl: "31536000",
  });

  if (uploadError) {
    if (isStorageDuplicateError(uploadError)) {
      for (const delay of [40, 80, 140, 220]) {
        await sleep(delay);
        const raced = await findExistingAssetBySha256(input, sha256, safeName, storage);
        if (raced) return raced;
      }
      // Storage has the canonical object from an interrupted earlier attempt without a catalog row.
      const existsInStorage = await storageObjectExists(storage, canonicalPath);
      if (existsInStorage) {
        const { data: pub } = storage.getPublicUrl(canonicalPath);
        const { data: recovered, error: recoverErr } = await input.admin
          .from("brand_assets")
          .insert({
            brand_id: input.brandId,
            name: safeName,
            asset_type: inferAssetType(input.mimeType),
            storage_path: canonicalPath,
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

        if (!recoverErr && recovered?.id) {
          return {
            url: pub.publicUrl,
            path: canonicalPath,
            name: safeName,
            type: input.mimeType,
            size: input.bytes.byteLength,
            width: input.width ?? null,
            height: input.height ?? null,
            sha256,
            deduplicated: true,
            assetId: String(recovered.id),
          };
        }
        if (isDbUniqueViolation(recoverErr)) {
          const raced = await findExistingAssetBySha256(input, sha256, safeName, storage);
          if (raced) return raced;
        }
      }
    }
    throw new Error(uploadError.message || "Media upload failed.");
  }

  // We own this freshly uploaded storage blob until capacity & registry succeed.
  // Any subsequent failure must roll back this object so zero orphans remain.
  const rollbackUploadedBlob = async () => {
    try {
      await storage.remove([canonicalPath]);
    } catch {
      // Best-effort cleanup if storage is unreachable during rollback.
    }
  };

  // Step 4: Post-upload concurrent over-quota verification across processes.
  if (capacityCheck) {
    const postcheck = await capacityCheck(0, { excludeBytes });
    if (!postcheck.ok && postcheck.reason === "limit_reached") {
      await rollbackUploadedBlob();
      throw new StorageQuotaError(postcheck.message, postcheck.status, postcheck.reason);
    }
  }

  // Step 5: Persist catalog metadata atomically; clean up blob on failure.
  const { data: pub } = storage.getPublicUrl(canonicalPath);
  const { data: inserted, error: insertError } = await input.admin
    .from("brand_assets")
    .insert({
      brand_id: input.brandId,
      name: safeName,
      asset_type: inferAssetType(input.mimeType),
      storage_path: canonicalPath,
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

  if (insertError || !inserted?.id) {
    if (isDbUniqueViolation(insertError)) {
      const winner = await findExistingAssetBySha256(input, sha256, safeName, storage);
      if (winner) {
        if (winner.path !== canonicalPath) {
          await rollbackUploadedBlob();
        }
        return winner;
      }
    }
    await rollbackUploadedBlob();
    throw new Error(
      "Unable to register uploaded media asset: " + (insertError?.message ?? "catalog write returned no record"),
    );
  }

  return {
    url: pub.publicUrl,
    path: canonicalPath,
    name: safeName,
    type: input.mimeType,
    size: input.bytes.byteLength,
    width: input.width ?? null,
    height: input.height ?? null,
    sha256,
    deduplicated: false,
    assetId: typeof inserted.id === "string" ? inserted.id : null,
  };
}

export async function saveOrReuseBrandMediaAsset(input: RegisterMediaAssetInput): Promise<RegisteredMediaAsset> {
  const sha256 = createHash("sha256").update(input.bytes).digest("hex");
  const dedupKey = `${input.brandId}:${sha256}`;
  const inFlight = inFlightDedups.get(dedupKey);
  if (inFlight) {
    const shared = await inFlight;
    return {
      ...shared,
      name: sanitizeMediaFilename(input.filename),
      deduplicated: true,
    };
  }

  const lockKey = input.workspaceId || input.brandId;
  const promise = withWorkspaceMediaLock(lockKey, () => runSaveOrReuseBrandMediaAsset(input));
  inFlightDedups.set(dedupKey, promise);
  try {
    return await promise;
  } finally {
    if (inFlightDedups.get(dedupKey) === promise) {
      inFlightDedups.delete(dedupKey);
    }
  }
}

function matchesAssetTokens(value: unknown, tokens: string[]): boolean {
  if (!value) return false;
  const serialized = typeof value === "string" ? value : JSON.stringify(value);
  return tokens.some((token) => token.length > 0 && serialized.includes(token));
}

export async function deleteBrandMediaAsset(input: {
  admin: SupabaseClient;
  brandId: string;
  assetId: string;
}): Promise<DeleteMediaAssetResult> {
  const { data: asset, error: lookupError } = await input.admin
    .from("brand_assets")
    .select("id,brand_id,name,storage_path,metadata")
    .eq("id", input.assetId)
    .eq("brand_id", input.brandId)
    .maybeSingle();

  if (lookupError) {
    throw new Error("Could not look up media asset: " + lookupError.message);
  }
  if (!asset) {
    return {
      deleted: false,
      status: 404,
      reason: "NOT_FOUND",
      message: "Media asset not found in this brand.",
    };
  }

  const storage = input.admin.storage.from(MEDIA_PUBLIC_BUCKET);
  const storagePath = typeof asset.storage_path === "string" ? asset.storage_path : null;
  const meta = asset.metadata && typeof asset.metadata === "object" && !Array.isArray(asset.metadata)
    ? asset.metadata as Record<string, unknown>
    : {};
  const tokens = new Set<string>();
  if (storagePath) {
    tokens.add(storagePath);
    const { data: pub } = storage.getPublicUrl(storagePath);
    if (pub?.publicUrl) tokens.add(pub.publicUrl);
  }
  if (typeof meta.publicUrl === "string" && meta.publicUrl) {
    tokens.add(meta.publicUrl);
  }
  const matchTokens = Array.from(tokens);
  const references: Array<{ type: "content" | "design" | "link_page" | "brand_identity"; id: string; label: string }> = [];

  if (matchTokens.length > 0) {
    const [contentRes, designsRes, linksRes, brandRes] = await Promise.all([
      input.admin.from("content_items").select("id,title,media_urls").eq("brand_id", input.brandId),
      input.admin.from("design_studio_projects").select("id,name,document").eq("brand_id", input.brandId),
      input.admin.from("arstar_link_pages").select("id,slug,avatar_url,links").eq("brand_id", input.brandId),
      input.admin.from("brands").select("id,name,visual_identity").eq("id", input.brandId).maybeSingle(),
    ]);

    if (contentRes.error) {
      throw new Error("Unable to verify content references before deletion: " + contentRes.error.message);
    }
    for (const row of contentRes.data ?? []) {
      if (matchesAssetTokens(row.media_urls, matchTokens)) {
        references.push({
          type: "content",
          id: String(row.id),
          label: typeof row.title === "string" && row.title ? row.title : "Content post",
        });
      }
    }

    if (!designsRes.error) {
      for (const row of designsRes.data ?? []) {
        if (matchesAssetTokens(row.document, matchTokens)) {
          references.push({
            type: "design",
            id: String(row.id),
            label: typeof row.name === "string" && row.name ? row.name : "Design project",
          });
        }
      }
    }

    if (!linksRes.error) {
      for (const row of linksRes.data ?? []) {
        if (matchesAssetTokens(row.avatar_url, matchTokens) || matchesAssetTokens(row.links, matchTokens)) {
          references.push({
            type: "link_page",
            id: String(row.id),
            label: typeof row.slug === "string" ? `Link page /l/${row.slug}` : "Link page",
          });
        }
      }
    }

    if (!brandRes.error && brandRes.data && matchesAssetTokens(brandRes.data.visual_identity, matchTokens)) {
      references.push({
        type: "brand_identity",
        id: String(brandRes.data.id),
        label: typeof brandRes.data.name === "string" ? `${brandRes.data.name} visual identity` : "Brand visual identity",
      });
    }
  }

  if (references.length > 0) {
    return {
      deleted: false,
      status: 409,
      reason: "ASSET_IN_USE",
      message: `This asset is currently referenced by ${references.length} item${references.length === 1 ? "" : "s"} and cannot be deleted while in use.`,
      referenceCount: references.length,
      references: references.slice(0, 10),
    };
  }

  const { error: deleteRowError } = await input.admin
    .from("brand_assets")
    .delete()
    .eq("id", input.assetId)
    .eq("brand_id", input.brandId);

  if (deleteRowError) {
    throw new Error("Could not delete media catalog record: " + deleteRowError.message);
  }

  let storageRemoved = false;
  if (storagePath) {
    const { data: siblingRows, error: siblingError } = await input.admin
      .from("brand_assets")
      .select("id")
      .eq("brand_id", input.brandId)
      .eq("storage_path", storagePath)
      .limit(1);

    if (!siblingError && (siblingRows ?? []).length === 0) {
      const { error: removeError } = await storage.remove([storagePath]);
      storageRemoved = !removeError;
    }
  }

  return {
    deleted: true,
    assetId: input.assetId,
    path: storagePath,
    storageRemoved,
  };
}
