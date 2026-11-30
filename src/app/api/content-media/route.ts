import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { sniffMediaSignature } from "@/lib/media/media-readiness";
import { readImageDimensions } from "@/lib/media/image-dimensions";
import { saveOrReuseBrandMediaAsset } from "@/lib/media/asset-registry";
import { recordStorageTransferEvent } from "@/lib/media/storage-telemetry";
import { StorageQuotaError } from "@/lib/billing/workspace-usage";

const MAX_BYTES = 512 * 1024 * 1024;
const ALLOWED = new Set(["image/jpeg", "image/png", "image/webp", "video/mp4", "video/quicktime", "video/webm"]);
const BUCKET = "brandmind-media";
const MIME_BY_SIGNATURE: Record<string,string> = {
  jpeg:"image/jpeg",png:"image/png",webp:"image/webp",mp4:"video/mp4",mov:"video/quicktime",webm:"video/webm",
};

async function ensureMediaBucket(admin: ReturnType<typeof createAdminClient>) {
  const { data: buckets, error: listError } = await admin.storage.listBuckets();
  if (listError) throw new Error("Unable to check media storage: " + listError.message);

  const exists = buckets?.some((bucket) => bucket.name === BUCKET);
  if (exists) return;

  const { error: createError } = await admin.storage.createBucket(BUCKET, {
    public: true,
    fileSizeLimit: "512MB",
    allowedMimeTypes: ["image/jpeg", "image/png", "image/webp", "video/mp4", "video/quicktime", "video/webm"],
  });

  if (createError && !/already exists|duplicate/i.test(createError.message)) {
    throw new Error("Unable to create media storage bucket: " + createError.message);
  }
}

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const { data: claims, error } = await supabase.auth.getClaims();
    const userId = claims?.claims?.sub;
    if (error || !userId) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

    const form = await request.formData();
    const file = form.get("file");
    const brandId = String(form.get("brandId") || "");
    if (!(file instanceof File) || !brandId) return NextResponse.json({ error: "file and brandId are required." }, { status: 400 });
    if (!ALLOWED.has(file.type)) return NextResponse.json({ error: "Supported media: JPG, PNG, WebP, MP4, MOV and WebM." }, { status: 400 });
    if (file.size > MAX_BYTES) return NextResponse.json({ error: "Media files must be 512 MB or smaller." }, { status: 400 });
    if (file.size < 12) return NextResponse.json({
      error: "This media file is empty or incomplete. Upload the original JPG, PNG, WebP, MP4, MOV or WebM.",
      code: "MEDIA_FILE_TRUNCATED",
    }, { status: 400 });
    // Never trust a browser-supplied MIME type or filename on its own.
    // A bounded header check catches renamed PNG/HTML/WebP files before any
    // provider-specific publish is attempted. Do not recompress/crop uploads.
    const header = new Uint8Array(await file.slice(0, 8192).arrayBuffer());
    const signature = sniffMediaSignature(header);
    const actualType = MIME_BY_SIGNATURE[signature];
    if (!actualType || actualType !== file.type) return NextResponse.json({
      error: actualType
        ? `Selected file is ${actualType}, but the browser labelled it ${file.type}. Re-export it in its real format instead of renaming the extension.`
        : "The file does not contain a recognized image or video signature. Re-export it and try again.",
      code:"MEDIA_SIGNATURE_MISMATCH",
    }, { status: 400 });
    const dimensions=["jpeg","png","webp"].includes(signature)
      ? readImageDimensions(header, signature as "jpeg"|"png"|"webp") : null;
    if (signature==="png" && !dimensions) return NextResponse.json({
      error:"This PNG header is incomplete or its image dimensions are invalid. Export the image again.",
      code:"MEDIA_DIMENSIONS_INVALID",
    }, { status: 400 });
    if (dimensions && dimensions.width*dimensions.height>100_000_000) return NextResponse.json({
      error:"This image exceeds 100 megapixels. Export a normal-sized version before uploading.",
      code:"MEDIA_PIXEL_LIMIT",
    }, { status: 400 });

    const { data: brand } = await supabase.from("brands").select("id, workspace_id, status").eq("id", brandId).maybeSingle();
    if (!brand || brand.status === "archived") return NextResponse.json({ error: "Brand not found." }, { status: 404 });

    const admin = createAdminClient();
    await ensureMediaBucket(admin);

    const bytes = new Uint8Array(await file.arrayBuffer());
    if (bytes.byteLength < 12 || bytes.byteLength > MAX_BYTES || bytes.byteLength !== file.size) {
      return NextResponse.json(
        { error: "Uploaded file size did not match the declared file length.", code: "MEDIA_SIZE_MISMATCH" },
        { status: 400 },
      );
    }

    const saved = await saveOrReuseBrandMediaAsset({
      admin,
      brandId,
      userId,
      filename: file.name,
      mimeType: file.type,
      bytes,
      width: dimensions?.width ?? null,
      height: dimensions?.height ?? null,
      source: "content-media",
      workspaceId: brand.workspace_id,
    });
    await recordStorageTransferEvent({
      admin,
      workspaceId: brand.workspace_id,
      brandId,
      assetId: saved.assetId,
      operation: "upload",
      bytesTransferred: saved.deduplicated ? 0 : bytes.byteLength,
      cacheStatus: saved.deduplicated ? "hit" : "origin",
      deliveryChannel: "api_upload",
    });
    return NextResponse.json({
      url: saved.url, path: saved.path, name: file.name,
      type: file.type, size: bytes.byteLength,
      width: saved.width, height: saved.height,
      deduplicated: saved.deduplicated,
      assetId: saved.assetId,
      inspection: dimensions ? "dimensions_read" : "signature_only",
    });
  } catch (error) {
    if (error instanceof StorageQuotaError) {
      return NextResponse.json({ error: error.message, code: error.code }, { status: error.status });
    }
    return NextResponse.json({ error: error instanceof Error ? error.message : "Upload failed." }, { status: 500 });
  }
}
