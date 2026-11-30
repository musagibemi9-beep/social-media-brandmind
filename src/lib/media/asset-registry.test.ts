import { describe, expect, it, vi } from "vitest";
import { inferAssetType, sanitizeMediaFilename, saveOrReuseBrandMediaAsset } from "./asset-registry";

vi.mock("server-only", () => ({}));

describe("brand media asset registry", () => {
  it("sanitizes media filenames and infers asset types safely", () => {
    expect(sanitizeMediaFilename("  hero poster (v2).png ")).toBe("hero-poster--v2-.png");
    expect(sanitizeMediaFilename("---")).toBe("media");
    expect(inferAssetType("image/png")).toBe("image");
    expect(inferAssetType("video/mp4")).toBe("video");
  });

  it("reuses an existing brand asset when SHA-256 and storage object match", async () => {
    const bytes = new Uint8Array([1, 2, 3, 4, 5, 6]);
    const upload = vi.fn();
    const list = vi.fn().mockResolvedValue({ data: [{ name: "uuid-existing.png" }] });
    const getPublicUrl = vi.fn().mockReturnValue({
      data: { publicUrl: "https://example.supabase.co/storage/v1/object/public/brandmind-media/brand-1/user-1/uuid-existing.png" },
    });
    const admin = {
      from: vi.fn().mockReturnValue({
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        limit: vi.fn().mockReturnThis(),
        maybeSingle: vi.fn().mockResolvedValue({
          data: {
            id: "asset-1",
            storage_path: "brand-1/user-1/uuid-existing.png",
            mime_type: "image/png",
            metadata: { width: 1200, height: 630 },
          },
        }),
      }),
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
    });

    expect(upload).not.toHaveBeenCalled();
    expect(result).toMatchObject({
      deduplicated: true,
      assetId: "asset-1",
      path: "brand-1/user-1/uuid-existing.png",
      width: 1200,
      height: 630,
    });
  });

  it("uploads and registers a new brand asset when no SHA-256 match exists", async () => {
    const bytes = new Uint8Array([9, 8, 7, 6, 5, 4]);
    const upload = vi.fn().mockResolvedValue({ error: null });
    const insertSingle = vi.fn().mockResolvedValue({ data: { id: "asset-new" } });
    const getPublicUrl = vi.fn().mockImplementation((path: string) => ({
      data: { publicUrl: `https://example.supabase.co/storage/v1/object/public/brandmind-media/${path}` },
    }));
    const admin = {
      from: vi.fn().mockImplementation(() => ({
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        limit: vi.fn().mockReturnThis(),
        maybeSingle: vi.fn().mockResolvedValue({ data: null }),
        insert: vi.fn().mockReturnValue({
          select: vi.fn().mockReturnValue({ maybeSingle: insertSingle }),
        }),
      })),
      storage: {
        from: vi.fn().mockReturnValue({ upload, getPublicUrl }),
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
    });

    expect(upload).toHaveBeenCalledOnce();
    expect(result).toMatchObject({
      deduplicated: false,
      assetId: "asset-new",
      type: "image/jpeg",
      size: 6,
    });
    expect(result.path).toContain("brand-1/user-1/");
  });
});
