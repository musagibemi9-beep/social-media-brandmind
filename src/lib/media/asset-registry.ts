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

export type MediaReferenceType = "content" | "design" | "link_page" | "brand_kit_page" | "brand_identity";

export type DeleteMediaAssetResult =
  | { deleted: true; assetId: string; path: string | null; storageRemoved: boolean }
  | {
      deleted: false;
      status: 404 | 409;
      reason: "NOT_FOUND" | "ASSET_IN_USE";
      message: string;
      referenceCount?: number;
      references?: Array<{ type: MediaReferenceType; id: string; label: string }>;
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

const PAGE_SIZE = 500;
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
    ? (existing.metadata as Record<string, unknown>)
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

async function reserveDistributedStorage(
  input: RegisterMediaAssetInput,
  sha256: string,
): Promise<{ reservationId: string | null }> {
  if (!input.workspaceId) {
    return { reservationId: null };
  }
  if (typeof input.admin.rpc !== "function") {
    throw new StorageQuotaError(
      "Distributed workspace storage reservation is temporarily unavailable. Upload paused safely.",
      503,
      "accounting_unavailable",
    );
  }
  const { data, error } = await input.admin.rpc("arstar_reserve_storage", {
    p_workspace_id: input.workspaceId,
    p_brand_id: input.brandId,
    p_sha256: sha256,
    p_bytes: Math.max(0, input.bytes.byteLength - (input.stagedBytesToExclude ?? 0)),
    p_ttl_seconds: 120,
  });

  if (error) {
    if (error.code === "P0001" && /MEDIA_OPERATION_CONFLICT/i.test(error.message ?? "")) {
      throw new StorageQuotaError(
        error.message || "A concurrent delete is currently running for this asset. Retry in a moment.",
        409,
        "media_locked",
      );
    }
    if (error.code === "P0001" || /STORAGE_LIMIT_REACHED/i.test(error.message ?? "")) {
      throw new StorageQuotaError(
        error.message || "Workspace storage allowance reached. Upload paused without removing existing files.",
        413,
        "limit_reached",
      );
    }
    throw new StorageQuotaError(
      "Distributed workspace storage reservation is temporarily unavailable. Upload paused safely.",
      503,
      "accounting_unavailable",
    );
  }

  const resId = data && typeof data === "object" && typeof (data as Record<string, unknown>).reservationId === "string"
    ? String((data as Record<string, unknown>).reservationId)
    : null;
  return { reservationId: resId };
}

async function releaseDistributedStorage(admin: SupabaseClient, reservationId: string | null): Promise<void> {
  if (!reservationId || typeof admin.rpc !== "function") return;
  try {
    await admin.rpc("arstar_release_storage_reservation", { p_reservation_id: reservationId });
  } catch {
    // TTL cleanup in SQL also expires un-released reservations automatically.
  }
}

async function runSaveOrReuseBrandMediaAsset(input: RegisterMediaAssetInput): Promise<RegisteredMediaAsset> {
  const safeName = sanitizeMediaFilename(input.filename);
  const sha256 = createHash("sha256").update(input.bytes).digest("hex");
  const storage = input.admin.storage.from(MEDIA_PUBLIC_BUCKET);
  const customCheckCapacity = input.checkCapacity ?? null;
  const capacityCheck: StorageAllowanceCheck | null = customCheckCapacity
    ?? (input.workspaceId
      ? (bytes, opts) => checkWorkspaceStorageAllowance(input.workspaceId!, bytes, opts)
      : null);
  const excludeBytes = input.stagedBytesToExclude ?? 0;

  // Step 1: Fast path for exact SHA-256 deduplication within this brand (zero net new bytes).
  const initialHit = await findExistingAssetBySha256(input, sha256, safeName, storage);
  if (initialHit) return initialHit;

  // Step 2: Acquire distributed workspace storage reservation (atomic cross-serverless lock) or precheck.
  let reservationId: string | null = null;
  if (!customCheckCapacity && input.workspaceId) {
    const reserved = await reserveDistributedStorage(input, sha256);
    reservationId = reserved.reservationId;
  }

  try {
    if (capacityCheck && !reservationId) {
      const precheck = await capacityCheck(input.bytes.byteLength, { excludeBytes });
      if (!precheck.ok) {
        throw new StorageQuotaError(precheck.message, precheck.status, precheck.reason);
      }
    }

    // Step 3: Upload to canonical content-addressed path with upsert:false.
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

    const rollbackUploadedBlob = async () => {
      try {
        await storage.remove([canonicalPath]);
      } catch {
        // Best-effort cleanup if storage is unreachable during rollback.
      }
    };

    // Step 4: Post-upload concurrent capacity check when using custom/local checker.
    if (capacityCheck && !reservationId) {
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
  } finally {
    await releaseDistributedStorage(input.admin, reservationId);
  }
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

async function fetchAllPaginatedRows<T extends Record<string, unknown>>(
  buildBaseQuery: () => unknown,
  label: string,
): Promise<T[]> {
  const probe = buildBaseQuery() as {
    range?: (from: number, to: number) => Promise<{ data: T[] | null; error: { message?: string } | null }>;
    then?: Promise<{ data: T[] | null; error: { message?: string } | null }>["then"];
  };

  // Preserve lightweight test mock chains that do not expose .range().
  if (typeof probe.range !== "function") {
    const res = await (probe as unknown as Promise<{ data: T[] | null; error: { message?: string } | null }>);
    if (res.error) throw new Error(`Unable to verify ${label} references before deletion: ${res.error.message ?? "query failed"}`);
    return res.data ?? [];
  }

  const rows: T[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const q = buildBaseQuery() as {
      range: (f: number, t: number) => Promise<{ data: T[] | null; error: { message?: string } | null }>;
    };
    const { data, error } = await q.range(from, from + PAGE_SIZE - 1);
    if (error) {
      throw new Error(`Unable to verify ${label} references before deletion: ${error.message ?? "query failed"}`);
    }
    const page = data ?? [];
    rows.push(...page);
    if (page.length < PAGE_SIZE) break;
  }
  return rows;
}

export async function deleteBrandMediaAsset(input: {
  admin: SupabaseClient;
  brandId: string;
  assetId: string;
  workspaceId?: string;
}): Promise<DeleteMediaAssetResult> {
  let workspaceId = input.workspaceId || "";
  if (!workspaceId) {
    const { data: brandScope, error: brandScopeError } = await input.admin
      .from("brands")
      .select("workspace_id")
      .eq("id", input.brandId)
      .maybeSingle();
    if (brandScopeError) {
      throw new StorageQuotaError(
        "Unable to verify workspace scope before media deletion. Asset kept intact.",
        503,
        "accounting_unavailable",
      );
    }
    if (typeof brandScope?.workspace_id === "string" && brandScope.workspace_id) {
      workspaceId = brandScope.workspace_id;
    }
  }
  const lockKey = workspaceId || input.brandId;

  return withWorkspaceMediaLock(lockKey, async () => {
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
      ? (asset.metadata as Record<string, unknown>)
      : {};
    const assetSha256 = typeof meta.sha256 === "string" && meta.sha256 ? meta.sha256 : null;

    let distributedLockId: string | null = null;
    if (workspaceId) {
      if (typeof input.admin.rpc !== "function") {
        throw new StorageQuotaError(
          "Distributed media deletion lock is temporarily unavailable. Asset kept intact.",
          503,
          "accounting_unavailable",
        );
      }
      const { data: acquiredLockId, error: lockError } = await input.admin.rpc("arstar_acquire_media_delete_lock", {
        p_workspace_id: workspaceId,
        p_brand_id: input.brandId,
        p_asset_id: input.assetId,
        p_sha256: assetSha256 ?? "",
        p_ttl_seconds: 60,
      });
      if (lockError) {
        if (lockError.code === "P0001" || /ASSET_IN_USE|MEDIA_OPERATION_CONFLICT/i.test(lockError.message ?? "")) {
          return {
            deleted: false,
            status: 409,
            reason: "ASSET_IN_USE",
            message:
              lockError.message ||
              "A concurrent media upload or deletion is active for this file. Please wait a moment and try again.",
            referenceCount: 1,
            references: [{ type: "content", id: input.assetId, label: "Concurrent media operation lock" }],
          };
        }
        throw new StorageQuotaError(
          "Distributed media deletion lock verification is temporarily unavailable. Asset kept intact.",
          503,
          "accounting_unavailable",
        );
      }
      distributedLockId = typeof acquiredLockId === "string" ? acquiredLockId : null;
    }

    try {
      if (assetSha256) {
        const { data: activeReservations, error: reservationError } = await input.admin
          .from("arstar_storage_reservations")
          .select("id")
          .eq("brand_id", input.brandId)
          .eq("sha256", assetSha256)
          .is("released_at", null)
          .gt("expires_at", new Date().toISOString())
          .limit(1);

        if (reservationError) {
          throw new Error("Unable to verify in-flight upload reservations before deletion: " + reservationError.message);
        }
        if ((activeReservations ?? []).length > 0) {
          return {
            deleted: false,
            status: 409,
            reason: "ASSET_IN_USE",
            message: "A concurrent upload is currently finalizing this media asset. Please wait a moment and try again.",
            referenceCount: 1,
            references: [{ type: "content", id: input.assetId, label: "In-flight upload reservation" }],
          };
        }
      }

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
      const references: Array<{ type: MediaReferenceType; id: string; label: string }> = [];

      if (matchTokens.length > 0) {
        // Fail closed if ANY reference query errors so live references are never bypassed.
        const [contentRows, designRows, linkRows, kitRows, identityRes, brandRes] = await Promise.all([
          fetchAllPaginatedRows(
            () => input.admin.from("content_items").select("id,title,media_urls").eq("brand_id", input.brandId),
            "content",
          ),
          fetchAllPaginatedRows(
            () => input.admin.from("design_studio_projects").select("id,name,document").eq("brand_id", input.brandId),
            "design",
          ),
          fetchAllPaginatedRows(
            () => input.admin.from("arstar_link_pages").select("id,slug,avatar_url,links").eq("brand_id", input.brandId),
            "link page",
          ),
          fetchAllPaginatedRows(
            () => input.admin.from("arstar_brand_kit_pages").select("brand_id,slug,is_public").eq("brand_id", input.brandId),
            "brand kit page",
          ),
          input.admin.from("brand_identity").select("id,brand_id,logo_url").eq("brand_id", input.brandId).maybeSingle(),
          input.admin.from("brands").select("id,name,workspace_id,visual_identity").eq("id", input.brandId).maybeSingle(),
        ]);

        if (identityRes.error) {
          throw new Error("Unable to verify brand identity references before deletion: " + identityRes.error.message);
        }
        if (brandRes.error) {
          throw new Error("Unable to verify brand references before deletion: " + brandRes.error.message);
        }

        for (const row of contentRows) {
          if (matchesAssetTokens(row.media_urls, matchTokens)) {
            references.push({
              type: "content",
              id: String(row.id),
              label: typeof row.title === "string" && row.title ? row.title : "Content post",
            });
          }
        }

        for (const row of designRows) {
          if (matchesAssetTokens(row.document, matchTokens)) {
            references.push({
              type: "design",
              id: String(row.id),
              label: typeof row.name === "string" && row.name ? row.name : "Design project",
            });
          }
        }

        for (const row of linkRows) {
          if (matchesAssetTokens(row.avatar_url, matchTokens) || matchesAssetTokens(row.links, matchTokens)) {
            references.push({
              type: "link_page",
              id: String(row.id),
              label: typeof row.slug === "string" ? `Link page /l/${row.slug}` : "Link page",
            });
          }
        }

        if (identityRes.data && matchesAssetTokens(identityRes.data.logo_url, matchTokens)) {
          references.push({
            type: "brand_identity",
            id: String(identityRes.data.id ?? input.brandId),
            label: typeof brandRes.data?.name === "string" ? `${brandRes.data.name} brand identity logo` : "Brand identity logo",
          });

          for (const kit of kitRows) {
            references.push({
              type: "brand_kit_page",
              id: String(kit.brand_id ?? input.brandId),
              label: typeof kit.slug === "string" ? `Brand kit /kit/${kit.slug}` : "Brand kit page",
            });
          }
        }

        if (brandRes.data && matchesAssetTokens(brandRes.data.visual_identity, matchTokens)) {
          references.push({
            type: "brand_identity",
            id: String(brandRes.data.id ?? input.brandId),
            label: typeof brandRes.data?.name === "string" ? `${brandRes.data.name} visual identity` : "Brand visual identity",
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
        // Check across ALL brands for any remaining catalog rows referencing the same storage_path before deleting blob.
        const { data: siblingRows, error: siblingError } = await input.admin
          .from("brand_assets")
          .select("id")
          .eq("storage_path", storagePath)
          .limit(1);

        if (siblingError) {
          throw new Error("Could not verify sibling asset references before storage cleanup: " + siblingError.message);
        }

        if ((siblingRows ?? []).length === 0) {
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
    } finally {
      if (distributedLockId && typeof input.admin.rpc === "function") {
        try {
          await input.admin.rpc("arstar_release_media_lock", { p_lock_id: distributedLockId });
        } catch {
          // TTL expiry releases lock automatically on unexpected crash.
        }
      }
    }
  });
}
