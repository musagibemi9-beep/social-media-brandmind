import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

const MAX_BYTES = 10 * 1024 * 1024;
const ALLOWED = new Set(["image/jpeg", "image/png", "image/webp"]);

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
    if (!ALLOWED.has(file.type)) return NextResponse.json({ error: "Only JPG, PNG and WebP images are supported." }, { status: 400 });
    if (file.size > MAX_BYTES) return NextResponse.json({ error: "Images must be 10 MB or smaller." }, { status: 400 });

    const { data: brand } = await supabase.from("brands").select("id").eq("id", brandId).maybeSingle();
    if (!brand) return NextResponse.json({ error: "Brand not found." }, { status: 404 });

    const admin = createAdminClient();
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "-");
    const path = `${brandId}/${userId}/${crypto.randomUUID()}-${safeName}`;
    const buffer = await file.arrayBuffer();
    const { error: uploadError } = await admin.storage.from("brandmind-media").upload(path, buffer, {
      contentType: file.type,
      upsert: false,
      cacheControl: "31536000",
    });
    if (uploadError) throw new Error(uploadError.message);
    const { data } = admin.storage.from("brandmind-media").getPublicUrl(path);
    return NextResponse.json({ url: data.publicUrl, path, name: file.name, type: file.type, size: file.size });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Upload failed." }, { status: 500 });
  }
}
