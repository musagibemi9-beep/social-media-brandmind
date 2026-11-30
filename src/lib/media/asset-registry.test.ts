import { describe, expect, it, vi } from "vitest";
import {
  deleteBrandMediaAsset,
  inferAssetType,
  sanitizeMediaFilename,
  saveOrReuseBrandMediaAsset,
} from "./asset-registry";
import { StorageQuotaError } from "@/lib/billing/workspace-usage";

vi.mock("server-only", () => ({}));

function createQueryChain(resolvedValue: { data: unknown; error: unknown }) {
  const chain: Record<string, unknown> = {
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    limit: vi.fn().mockReturnThis(),
    maybeSingle: vi.fn().mockResolvedValue(resolvedValue),
    then: (resolve: (val: unknown) => unknown) => Promise.resolve(resolvedValue).then(resolve),
  };
  return chain;
}

describe("brand media asset registry", () => {
  it("sanitizes media filenames and infers asset types safely", () => {
    expect(sanitizeMediaFilename("  hero poster (v2).png ")).toBe("hero-poster--v2-.png");
    expect(sanitizeMediaFilename("---")).toBe("media");
    expect(inferAssetType("image/png")).toBe("image");
    expect(inferAssetType("video/mp4")).toBe("video");
  });

  it("reuses an existing brand asset without consuming extra quota when SHA-256 matches", async () => {
    const bytes = new Uint8Array([1, 2, 3, 4, 5, 6]);
    const upload = vi.fn();
    const list = vi.fn().mockResolvedValue({ data: [{ name: "uuid-existing.png" }], error: null });
    const getPublicUrl = vi.fn().mockReturnValue({
      data: { publicUrl: "https://example.supabase.co/storage/v1/object/public/brandmind-media/brand-1/user-1/uuid-existing.png" },
    });
    const checkCapacity = vi.fn().mockResolvedValue({
      ok: false,
      status: 413,
      reason: "limit_reached",
      message: "Storage full",
    });
    const admin = {
      from: vi.fn().mockReturnValue(
        createQueryChain({
          data: {
            id: "asset-1",
            storage_path: "brand-1/user-1/uuid-existing.png",
            mime_type: "image/png",
            metadata: { width: 1200, height: 630 },
          },
          error: null,
        }),
      ),
      storage: {
        from: vi.fn().mockReturnValue({ upload, list, getPublicUrl }),
      },
    };

    const result = await saveOrReuseBrandMediaAsset({
      admin: admin as never,
      brandId: "brand-1",
      userId: "user-1",
      filename: "poster.png",
      mimeType: "image/png",
      bytes,
      width: 1200,
      height: 630,
      checkCapacity,
    });

    expect(upload).not.toHaveBeenCalled();
    expect(checkCapacity).not.toHaveBeenCalled();
    expect(result).toMatchObject({
      deduplicated: true,
      assetId: "asset-1",
      path: "brand-1/user-1/uuid-existing.png",
      width: 1200,
      height: 630,
    });
  });

  it("uploads and registers a new brand asset at a canonical SHA-256 path", async () => {
    const bytes = new Uint8Array([9, 8, 7, 6, 5, 4]);
    const upload = vi.fn().mockResolvedValue({ error: null });
    const remove = vi.fn().mockResolvedValue({ error: null });
    const insertSingle = vi.fn().mockResolvedValue({ data: { id: "asset-new" }, error: null });
    const getPublicUrl = vi.fn().mockImplementation((path: string) => ({
      data: { publicUrl: `https://example.supabase.co/storage/v1/object/public/brandmind-media/${path}` },
    }));
    const checkCapacity = vi.fn().mockResolvedValue({ ok: true });
    const admin = {
      from: vi.fn().mockImplementation(() => ({
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        limit: vi.fn().mockReturnThis(),
        maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
        insert: vi.fn().mockReturnValue({
          select: vi.fn().mockReturnValue({ maybeSingle: insertSingle }),
        }),
      })),
      storage: {
        from: vi.fn().mockReturnValue({ upload, remove, getPublicUrl }),
      },
    };

    const result = await saveOrReuseBrandMediaAsset({
      admin: admin as never,
      brandId: "brand-1",
      userId: "user-1",
      filename: "launch.jpg",
      mimeType: "image/jpeg",
      bytes,
      width: 1080,
      height: 1080,
      source: "content-studio",
      checkCapacity,
    });

    expect(upload).toHaveBeenCalledOnce();
    expect(remove).not.toHaveBeenCalled();
    expect(checkCapacity).toHaveBeenCalledTimes(2);
    expect(result).toMatchObject({
      deduplicated: false,
      assetId: "asset-new",
      type: "image/jpeg",
      size: 6,
    });
    expect(result.path).toBe(`brand-1/sha256/${result.sha256}.jpg`);
  });

  it("coalesces simultaneous identical uploads into a single storage write and catalog row", async () => {
    const bytes = new Uint8Array([42, 43, 44, 45, 46]);
    const upload = vi.fn().mockImplementation(async () => {
      await new Promise((r) => setTimeout(r, 20));
      return { error: null };
    });
    const insertSingle = vi.fn().mockResolvedValue({ data: { id: "asset-coalesced" }, error: null });
    const getPublicUrl = vi.fn().mockImplementation((path: string) => ({
      data: { publicUrl: `https://example.supabase.co/storage/v1/object/public/brandmind-media/${path}` },
    }));
    const admin = {
      from: vi.fn().mockImplementation(() => ({
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        limit: vi.fn().mockReturnThis(),
        maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
        insert: vi.fn().mockReturnValue({
          select: vi.fn().mockReturnValue({ maybeSingle: insertSingle }),
        }),
      })),
      storage: {
        from: vi.fn().mockReturnValue({ upload, getPublicUrl }),
      },
    };

    const [first, second] = await Promise.all([
      saveOrReuseBrandMediaAsset({
        admin: admin as never,
        brandId: "brand-conc",
        userId: "user-1",
        filename: "first.png",
        mimeType: "image/png",
        bytes,
      }),
      saveOrReuseBrandMediaAsset({
        admin: admin as never,
        brandId: "brand-conc",
        userId: "user-2",
        filename: "second.png",
        mimeType: "image/png",
        bytes,
      }),
    ]);

    expect(upload).toHaveBeenCalledTimes(1);
    expect(insertSingle).toHaveBeenCalledTimes(1);
    expect(first.assetId).toBe("asset-coalesced");
    expect(second.assetId).toBe("asset-coalesced");
    expect(first.path).toBe(second.path);
    expect(second.deduplicated).toBe(true);
  });

  it("recovers cleanly when another serverless instance wins the storage upload race (409)", async () => {
    const bytes = new Uint8Array([77, 78, 79, 80]);
    let selectCalls = 0;
    const upload = vi.fn().mockResolvedValue({ error: { message: "The resource already exists", statusCode: "409" } });
    const list = vi.fn().mockResolvedValue({ data: [{ name: "any" }], error: null });
    const getPublicUrl = vi.fn().mockImplementation((path: string) => ({
      data: { publicUrl: `https://example.supabase.co/storage/v1/object/public/brandmind-media/${path}` },
    }));
    const admin = {
      from: vi.fn().mockImplementation(() => ({
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        limit: vi.fn().mockReturnThis(),
        maybeSingle: vi.fn().mockImplementation(async () => {
          selectCalls += 1;
          if (selectCalls === 1) return { data: null, error: null };
          return {
            data: {
              id: "asset-winner",
              storage_path: "brand-race/sha256/winning-file.png",
              mime_type: "image/png",
              metadata: { width: 800, height: 800 },
            },
            error: null,
          };
        }),
      })),
      storage: {
        from: vi.fn().mockReturnValue({
          upload,
          list: vi.fn().mockResolvedValue({ data: [{ name: "winning-file.png" }], error: null }),
          getPublicUrl,
        }),
      },
    };
    void list;

    const result = await saveOrReuseBrandMediaAsset({
      admin: admin as never,
      brandId: "brand-race",
      userId: "user-1",
      filename: "poster.png",
      mimeType: "image/png",
      bytes,
    });

    expect(result).toMatchObject({
      deduplicated: true,
      assetId: "asset-winner",
      path: "brand-race/sha256/winning-file.png",
    });
  });

  it("cleans up the uploaded storage object when catalog registration fails (zero orphans)", async () => {
    const bytes = new Uint8Array([11, 22, 33, 44]);
    const upload = vi.fn().mockResolvedValue({ error: null });
    const remove = vi.fn().mockResolvedValue({ error: null });
    const getPublicUrl = vi.fn().mockImplementation((path: string) => ({
      data: { publicUrl: `https://example.supabase.co/storage/v1/object/public/brandmind-media/${path}` },
    }));
    const admin = {
      from: vi.fn().mockImplementation(() => ({
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        limit: vi.fn().mockReturnThis(),
        maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
        insert: vi.fn().mockReturnValue({
          select: vi.fn().mockReturnValue({
            maybeSingle: vi.fn().mockResolvedValue({ data: null, error: { code: "50000", message: "db write failed" } }),
          }),
        }),
      })),
      storage: {
        from: vi.fn().mockReturnValue({ upload, remove, getPublicUrl }),
      },
    };

    await expect(
      saveOrReuseBrandMediaAsset({
        admin: admin as never,
        brandId: "brand-orphan",
        userId: "user-1",
        filename: "poster.png",
        mimeType: "image/png",
        bytes,
      }),
    ).rejects.toThrow(/Unable to register uploaded media asset/);

    expect(upload).toHaveBeenCalledOnce();
    expect(remove).toHaveBeenCalledOnce();
  });

  it("rolls back newly uploaded blobs when concurrent capacity verification overflows (413)", async () => {
    const bytes = new Uint8Array([99, 98, 97, 96]);
    const upload = vi.fn().mockResolvedValue({ error: null });
    const remove = vi.fn().mockResolvedValue({ error: null });
    const insert = vi.fn();
    const getPublicUrl = vi.fn().mockImplementation((path: string) => ({
      data: { publicUrl: `https://example.supabase.co/storage/v1/object/public/brandmind-media/${path}` },
    }));
    const checkCapacity = vi
      .fn()
      .mockResolvedValueOnce({ ok: true })
      .mockResolvedValueOnce({
        ok: false,
        status: 413,
        reason: "limit_reached",
        message: "Workspace storage allowance (100 MB) reached.",
      });
    const admin = {
      from: vi.fn().mockImplementation(() => ({
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        limit: vi.fn().mockReturnThis(),
        maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
        insert,
      })),
      storage: {
        from: vi.fn().mockReturnValue({ upload, remove, getPublicUrl }),
      },
    };

    await expect(
      saveOrReuseBrandMediaAsset({
        admin: admin as never,
        brandId: "brand-cap",
        userId: "user-1",
        filename: "overflow.png",
        mimeType: "image/png",
        bytes,
        checkCapacity,
      }),
    ).rejects.toBeInstanceOf(StorageQuotaError);

    expect(upload).toHaveBeenCalledOnce();
    expect(remove).toHaveBeenCalledOnce();
    expect(insert).not.toHaveBeenCalled();
  });

  it("blocks deleting a shared asset while referenced by content items and deletes only when unreferenced", async () => {
    const storagePath = "brand-1/sha256/abc.png";
    const publicUrl = `https://example.supabase.co/storage/v1/object/public/brandmind-media/${storagePath}`;
    const remove = vi.fn().mockResolvedValue({ error: null });
    const deleteRowEq2 = vi.fn().mockResolvedValue({ error: null });
    const deleteRowEq1 = vi.fn().mockReturnValue({ eq: deleteRowEq2 });
    const deleteRow = vi.fn().mockReturnValue({ eq: deleteRowEq1 });

    const makeAdmin = (contentRows: unknown[], siblingRows: unknown[] = []) => ({
      from: vi.fn().mockImplementation((table: string) => {
        if (table === "brand_assets") {
          return {
            select: vi.fn().mockImplementation((cols: string) => {
              if (cols === "id") {
                return createQueryChain({ data: siblingRows, error: null });
              }
              return createQueryChain({
                data: { id: "asset-1", brand_id: "brand-1", name: "abc.png", storage_path: storagePath, metadata: { publicUrl } },
                error: null,
              });
            }),
            delete: deleteRow,
          };
        }
        if (table === "content_items") {
          return createQueryChain({ data: contentRows, error: null });
        }
        if (table === "arstar_brand_kit_pages" || table === "brand_identity" || table === "brands") {
          return createQueryChain({ data: null, error: null });
        }
        return createQueryChain({ data: [], error: null });
      }),
      storage: {
        from: vi.fn().mockReturnValue({
          getPublicUrl: vi.fn().mockReturnValue({ data: { publicUrl } }),
          remove,
        }),
      },
    });

    const blocked = await deleteBrandMediaAsset({
      admin: makeAdmin([{ id: "post-9", title: "Launch Post", media_urls: [publicUrl] }]) as never,
      brandId: "brand-1",
      assetId: "asset-1",
    });
    expect(blocked).toMatchObject({ deleted: false, status: 409, reason: "ASSET_IN_USE", referenceCount: 1 });
    expect(remove).not.toHaveBeenCalled();

    const deletedKeepSibling = await deleteBrandMediaAsset({
      admin: makeAdmin([], [{ id: "asset-sibling" }]) as never,
      brandId: "brand-1",
      assetId: "asset-1",
    });
    expect(deletedKeepSibling).toMatchObject({ deleted: true, storageRemoved: false });
    expect(remove).not.toHaveBeenCalled();

    const deletedClean = await deleteBrandMediaAsset({
      admin: makeAdmin([], []) as never,
      brandId: "brand-1",
      assetId: "asset-1",
    });
    expect(deletedClean).toMatchObject({ deleted: true, storageRemoved: true });
    expect(remove).toHaveBeenCalledWith([storagePath]);
  });

  it("blocks deletion when referenced by brand identity logo + public kit page, active storage reservation, or query errors", async () => {
    const storagePath = "brand-1/sha256/kit-logo.png";
    const publicUrl = `https://example.supabase.co/storage/v1/object/public/brandmind-media/${storagePath}`;
    const remove = vi.fn().mockResolvedValue({ error: null });
    const fakeHash = "deadbeef".repeat(8);

    const makeFailAdmin = (opts: {
      kitRow?: unknown;
      kitError?: { message: string } | null;
      identityRow?: unknown;
      reservations?: unknown[];
      studioProjects?: unknown[];
      visualIdentity?: unknown;
      lockError?: { code?: string; message: string } | null;
    }) => ({
      rpc: vi.fn().mockImplementation(async (fn: string) => {
        if (fn === "arstar_acquire_media_delete_lock") {
          if (opts.lockError) return { data: null, error: opts.lockError };
          return { data: "lock-uuid-1", error: null };
        }
        if (fn === "arstar_release_media_lock") {
          return { data: true, error: null };
        }
        return { data: null, error: null };
      }),
      from: vi.fn().mockImplementation((table: string) => {
        if (table === "brand_assets") {
          return {
            select: vi.fn().mockReturnValue(
              createQueryChain({
                data: {
                  id: "asset-kit",
                  brand_id: "brand-1",
                  name: "kit.png",
                  storage_path: storagePath,
                  metadata: { publicUrl, sha256: fakeHash },
                },
                error: null,
              }),
            ),
          };
        }
        if (table === "arstar_storage_reservations") {
          const chain: Record<string, unknown> = {
            select: vi.fn().mockReturnThis(),
            eq: vi.fn().mockReturnThis(),
            is: vi.fn().mockReturnThis(),
            gt: vi.fn().mockReturnThis(),
            limit: vi.fn().mockResolvedValue({ data: opts.reservations ?? [], error: null }),
          };
          return chain;
        }
        if (table === "brand_identity") {
          return createQueryChain({ data: opts.identityRow ?? null, error: null });
        }
        if (table === "arstar_brand_kit_pages") {
          return createQueryChain({ data: opts.kitRow ? [opts.kitRow] : [], error: opts.kitError ?? null });
        }
        if (table === "design_studio_projects") {
          return createQueryChain({ data: opts.studioProjects ?? [], error: null });
        }
        if (table === "brands") {
          return createQueryChain({
            data: { id: "brand-1", name: "Acme", workspace_id: "ws-1", visual_identity: opts.visualIdentity ?? null },
            error: null,
          });
        }
        return createQueryChain({ data: [], error: null });
      }),
      storage: {
        from: vi.fn().mockReturnValue({
          getPublicUrl: vi.fn().mockReturnValue({ data: { publicUrl } }),
          remove,
        }),
      },
    });

    const blockedByReservation = await deleteBrandMediaAsset({
      admin: makeFailAdmin({ reservations: [{ id: "res-active" }] }) as never,
      brandId: "brand-1",
      workspaceId: "ws-1",
      assetId: "asset-kit",
    });
    expect(blockedByReservation).toMatchObject({ deleted: false, status: 409, reason: "ASSET_IN_USE" });
    expect(remove).not.toHaveBeenCalled();

    const blockedByIdentityAndKit = await deleteBrandMediaAsset({
      admin: makeFailAdmin({
        identityRow: { id: "ident-1", brand_id: "brand-1", logo_url: publicUrl },
        kitRow: { brand_id: "brand-1", slug: "acme", is_public: true },
      }) as never,
      brandId: "brand-1",
      workspaceId: "ws-1",
      assetId: "asset-kit",
    });
    expect(blockedByIdentityAndKit).toMatchObject({ deleted: false, status: 409, reason: "ASSET_IN_USE" });
    if (!blockedByIdentityAndKit.deleted) {
      expect(blockedByIdentityAndKit.references).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ type: "brand_identity" }),
          expect.objectContaining({ type: "brand_kit_page", label: expect.stringContaining("/kit/acme") }),
        ]),
      );
    }
    expect(remove).not.toHaveBeenCalled();

    const blockedByStudio = await deleteBrandMediaAsset({
      admin: makeFailAdmin({
        studioProjects: [{ id: "proj-1", name: "Hero Deck", document: { pages: [{ objects: [{ src: publicUrl }] }] } }],
      }) as never,
      brandId: "brand-1",
      workspaceId: "ws-1",
      assetId: "asset-kit",
    });
    expect(blockedByStudio).toMatchObject({ deleted: false, status: 409, reason: "ASSET_IN_USE" });
    expect(remove).not.toHaveBeenCalled();

    await expect(
      deleteBrandMediaAsset({
        admin: makeFailAdmin({ kitError: { message: "transient db error" } }) as never,
        brandId: "brand-1",
        workspaceId: "ws-1",
        assetId: "asset-kit",
      }),
    ).rejects.toThrow(/Unable to verify brand kit page references/);
    expect(remove).not.toHaveBeenCalled();

    const blockedByVisualIdentity = await deleteBrandMediaAsset({
      admin: makeFailAdmin({
        visualIdentity: { heroBannerUrl: publicUrl },
      }) as never,
      brandId: "brand-1",
      workspaceId: "ws-1",
      assetId: "asset-kit",
    });
    expect(blockedByVisualIdentity).toMatchObject({ deleted: false, status: 409, reason: "ASSET_IN_USE" });
    expect(remove).not.toHaveBeenCalled();

    const blockedByLockConflict = await deleteBrandMediaAsset({
      admin: makeFailAdmin({
        lockError: { code: "P0001", message: "ASSET_IN_USE: active upload" },
      }) as never,
      brandId: "brand-1",
      workspaceId: "ws-1",
      assetId: "asset-kit",
    });
    expect(blockedByLockConflict).toMatchObject({ deleted: false, status: 409, reason: "ASSET_IN_USE" });

    await expect(
      deleteBrandMediaAsset({
        admin: makeFailAdmin({
          lockError: { code: "42883", message: "missing lock rpc" },
        }) as never,
        brandId: "brand-1",
        workspaceId: "ws-1",
        assetId: "asset-kit",
      }),
    ).rejects.toBeInstanceOf(StorageQuotaError);
  });

  it("reserves and releases distributed storage slots and fails closed when storage RPC is missing or media locked", async () => {
    const bytes = new Uint8Array([3, 1, 4, 1, 5]);
    const upload = vi.fn().mockResolvedValue({ error: null });
    const insertSingle = vi.fn().mockResolvedValue({ data: { id: "asset-dist" }, error: null });
    const getPublicUrl = vi.fn().mockImplementation((p: string) => ({ data: { publicUrl: "https://example.supabase.co/storage/v1/object/public/brandmind-media/" + p } }));
    const rpc = vi.fn().mockImplementation(async (fn: string) => {
      if (fn === "arstar_reserve_storage") return { data: { reserved: true, reservationId: "res-1" }, error: null };
      if (fn === "arstar_release_storage_reservation") return { data: true, error: null };
      return { data: null, error: null };
    });

    const admin = {
      rpc,
      from: vi.fn().mockImplementation(() => ({
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        limit: vi.fn().mockReturnThis(),
        maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
        insert: vi.fn().mockReturnValue({ select: vi.fn().mockReturnValue({ maybeSingle: insertSingle }) }),
      })),
      storage: { from: vi.fn().mockReturnValue({ upload, getPublicUrl }) },
    };

    const res = await saveOrReuseBrandMediaAsset({
      admin: admin as never,
      brandId: "brand-dist",
      workspaceId: "ws-dist",
      userId: "user-1",
      filename: "dist.png",
      mimeType: "image/png",
      bytes,
    });

    expect(res.assetId).toBe("asset-dist");
    expect(rpc).toHaveBeenCalledWith("arstar_reserve_storage", expect.objectContaining({ p_workspace_id: "ws-dist" }));
    expect(rpc).toHaveBeenCalledWith("arstar_release_storage_reservation", { p_reservation_id: "res-1" });

    // Missing RPC (42883) must fail closed with 503 StorageQuotaError instead of silently bypassing quota.
    const failClosedAdmin = {
      ...admin,
      rpc: vi.fn().mockResolvedValue({ data: null, error: { code: "42883", message: "missing arstar_reserve_storage" } }),
    };
    await expect(
      saveOrReuseBrandMediaAsset({
        admin: failClosedAdmin as never,
        brandId: "brand-dist",
        workspaceId: "ws-dist",
        userId: "user-1",
        filename: "fail-closed.png",
        mimeType: "image/png",
        bytes: new Uint8Array([9, 9, 9]),
      }),
    ).rejects.toMatchObject({ status: 503, reason: "accounting_unavailable" });

    // Concurrent delete lock conflict (MEDIA_OPERATION_CONFLICT) must surface as 409 media_locked.
    const lockedAdmin = {
      ...admin,
      rpc: vi.fn().mockResolvedValue({
        data: null,
        error: { code: "P0001", message: "MEDIA_OPERATION_CONFLICT: deletion running" },
      }),
    };
    await expect(
      saveOrReuseBrandMediaAsset({
        admin: lockedAdmin as never,
        brandId: "brand-dist",
        workspaceId: "ws-dist",
        userId: "user-1",
        filename: "locked.png",
        mimeType: "image/png",
        bytes: new Uint8Array([8, 8, 8]),
      }),
    ).rejects.toMatchObject({ status: 409, reason: "media_locked" });
  });
});
