import { createHash } from "node:crypto";
import { headers } from "next/headers";
import { createAdminClient } from "@/lib/supabase/admin";
import { shouldTrackPublicPageView } from "./growth-validation";

export async function trackPublicPageView(kind: "link" | "brand_kit", slug: string): Promise<void> {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return;
  try {
    const h = await headers();
    const userAgent = h.get("user-agent");
    if (
      !shouldTrackPublicPageView({
        userAgent,
        purpose: h.get("purpose"),
        xPurpose: h.get("x-purpose"),
        nextRouterPrefetch: h.get("next-router-prefetch"),
      })
    ) {
      return;
    }

    const forwardedFor = h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip")?.trim() || "unknown";
    const hourBucket = new Date().toISOString().slice(0, 13);
    const visitorHash = createHash("sha256")
      .update(`${kind}|${slug}|${forwardedFor}|${userAgent ?? ""}|${hourBucket}`)
      .digest("hex")
      .slice(0, 32);

    const admin = createAdminClient();
    await admin.rpc("arstar_increment_public_page_view", {
      p_kind: kind,
      p_slug: slug,
      p_visitor_hash: visitorHash,
    });
  } catch {
    // Non-fatal if telemetry/view-counter fails.
  }
}
