import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { listMyWorkspacesAndBrands } from "@/lib/workspaces/workspace-service";
import { libraryAssets } from "@/lib/media/library-assets";
import { deleteBrandMediaAsset } from "@/lib/media/asset-registry";
import { recordStorageTransferEvent } from "@/lib/media/storage-telemetry";
import { StorageQuotaError } from "@/lib/billing/workspace-usage";

export const dynamic = "force-dynamic";
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function GET(request: Request) {
  const db = await createClient();
  const { data: auth, error } = await db.auth.getClaims();
  if (error || !auth?.claims?.sub) return json({ error: "Sign in first." }, 401);

  const brandId = new URL(request.url).searchParams.get("brandId");
  if (!brandId || !/^[a-zA-Z0-9-]{1,80}$/.test(brandId)) return json({ error: "Choose a brand." }, 400);

  const workspaces = await listMyWorkspacesAndBrands();
  const brand = workspaces.flatMap((w) => w.brands).find((b) => b.id === brandId && b.status !== "archived");
  if (!brand) return json({ error: "Brand unavailable." }, 404);

  const storageBase = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").replace(/\/$/, "");
  const [{ data, error: readError }, { data: registered }] = await Promise.all([
    db.from("content_items").select("media_urls").eq("brand_id", brand.id).order("updated_at", { ascending: false }).limit(60),
    db.from("brand_assets")
      .select("id,name,storage_path,mime_type,metadata,created_at")
      .eq("brand_id", brand.id)
      .in("asset_type", ["image", "video"])
      .not("storage_path", "is", null)
      .order("created_at", { ascending: false })
      .limit(40),
  ]);

  if (readError) return json({ error: "Media library unavailable." }, 503);

  const registeredRows = storageBase
    ? (registered ?? []).flatMap((row) =>
      typeof row.storage_path === "string" && row.storage_path.startsWith(brand.id + "/")
        ? [{ media_urls: [`${storageBase}/storage/v1/object/public/brandmind-media/${row.storage_path}`] }]
        : [])
    : [];

  const assetRecords = storageBase
    ? (registered ?? []).flatMap((row) => {
      if (typeof row.storage_path !== "string" || !row.storage_path.startsWith(brand.id + "/")) return [];
      const meta = row.metadata && typeof row.metadata === "object" && !Array.isArray(row.metadata)
        ? row.metadata as Record<string, unknown>
        : {};
      return [{
        id: row.id,
        name: row.name,
        mime: row.mime_type,
        url: `${storageBase}/storage/v1/object/public/brandmind-media/${row.storage_path}`,
        size: typeof meta.size === "number" ? meta.size : null,
        sha256: typeof meta.sha256 === "string" ? meta.sha256 : null,
        createdAt: row.created_at,
      }];
    })
    : [];

  return json({
    assets: libraryAssets([...registeredRows, ...(data ?? [])], brand.id, process.env.NEXT_PUBLIC_SUPABASE_URL ?? ""),
    registeredAssets: assetRecords,
    scope: "Latest 40 registered assets and 60 content records, up to 40 unique publishing assets",
  });
}

export async function DELETE(request: Request) {
  const db = await createClient();
  const { data: auth, error } = await db.auth.getClaims();
  const userId = auth?.claims?.sub;
  if (error || !userId) return json({ error: "Sign in first." }, 401);

  const url = new URL(request.url);
  const brandId = url.searchParams.get("brandId") ?? "";
  const assetId = url.searchParams.get("assetId") ?? "";
  if (!UUID.test(brandId) || !UUID.test(assetId)) {
    return json({ error: "Valid brandId and assetId are required." }, 400);
  }

  const workspaces = await listMyWorkspacesAndBrands();
  const workspace = workspaces.find((w) => w.brands.some((b) => b.id === brandId && b.status !== "archived"));
  if (!workspace) return json({ error: "Brand unavailable." }, 404);
  const [{ data: membership }, { data: wsOwner }] = await Promise.all([
    db.from("workspace_members").select("role").eq("workspace_id", workspace.id).eq("user_id", userId).maybeSingle(),
    db.from("workspaces").select("owner_id").eq("id", workspace.id).maybeSingle(),
  ]);
  const isOwnerOrAdmin = wsOwner?.owner_id === userId || membership?.role === "owner" || membership?.role === "admin";
  if (!isOwnerOrAdmin) {
    return json({ error: "Only workspace owners and admins can delete brand media assets." }, 403);
  }

  try {
    const admin = createAdminClient();
    const result = await deleteBrandMediaAsset({
      admin,
      brandId,
      assetId,
      workspaceId: workspace.id,
    });
    if (!result.deleted) {
      return json(
        {
          error: result.message,
          code: result.reason,
          referenceCount: result.referenceCount ?? 0,
          references: result.references ?? [],
        },
        result.status,
      );
    }
    await recordStorageTransferEvent({
      admin,
      workspaceId: workspace.id,
      brandId,
      assetId,
      operation: "delete",
      bytesTransferred: 0,
      cacheStatus: "unknown",
      deliveryChannel: "api_upload",
    });
    return json(result);
  } catch (err) {
    if (err instanceof StorageQuotaError) {
      return json({ error: err.message, code: err.code }, err.status);
    }
    return json({ error: err instanceof Error ? err.message : "Could not delete media asset." }, 500);
  }
}
