import { notFound } from "next/navigation";
import SafeImage from "@/components/safe-image";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  normalizeGrowthSlug,
  normalizeHexColor,
  sanitizeSafePublicHref,
} from "@/lib/growth/growth-validation";
import { trackPublicPageView } from "@/lib/growth/public-page-view-server";

export const dynamic = "force-dynamic";

export default async function PublicBrandKitPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const cleanSlug = normalizeGrowthSlug(slug);
  if (!cleanSlug) notFound();

  const supabase = await createClient();
  const { data: kit, error } = await supabase
    .from("arstar_brand_kit_pages")
    .select("brand_id,slug,is_public,headline,accent,show_palette,show_voice,show_pillars,views")
    .eq("slug", cleanSlug)
    .eq("is_public", true)
    .maybeSingle();

  if (error || !kit) notFound();

  await trackPublicPageView("brand_kit", cleanSlug);

  let brand: {
    name: string;
    website_url: string | null;
    mission: string | null;
    vision: string | null;
    tone_of_voice: string | null;
    content_pillars: string[] | null;
  } | null = null;
  let identity: {
    logo_url: string | null;
    primary_color: string | null;
    secondary_color: string | null;
    accent_color: string | null;
    background_color: string | null;
    text_color: string | null;
    heading_font: string | null;
    body_font: string | null;
    visual_style: string | null;
  } | null = null;

  if (process.env.SUPABASE_SERVICE_ROLE_KEY) {
    try {
      const admin = createAdminClient();
      const [brandRes, idRes] = await Promise.all([
        admin
          .from("brands")
          .select("name,website_url,mission,vision,tone_of_voice,content_pillars")
          .eq("id", kit.brand_id)
          .neq("status", "archived")
          .maybeSingle(),
        admin
          .from("brand_identity")
          .select("logo_url,primary_color,secondary_color,accent_color,background_color,text_color,heading_font,body_font,visual_style")
          .eq("brand_id", kit.brand_id)
          .maybeSingle(),
      ]);
      brand = brandRes.data;
      identity = idRes.data;
    } catch {
      // Fallback to kit-only metadata if admin lookup is unavailable.
    }
  }

  const accent = normalizeHexColor(kit.accent, "#6500D4");
  const logoUrl = sanitizeSafePublicHref(identity?.logo_url);
  const websiteUrl = sanitizeSafePublicHref(brand?.website_url);
  const swatches = [
    { label: "Primary", hex: identity?.primary_color },
    { label: "Secondary", hex: identity?.secondary_color },
    { label: "Accent", hex: identity?.accent_color },
    { label: "Background", hex: identity?.background_color },
    { label: "Text", hex: identity?.text_color },
  ].filter((s): s is { label: string; hex: string } => typeof s.hex === "string" && /^#[0-9a-f]{6}$/i.test(s.hex));

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-10 text-slate-900 sm:px-8">
      <article className="mx-auto max-w-3xl space-y-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5">
          <div className="flex items-center gap-4">
            {logoUrl && (
              <SafeImage
                src={logoUrl}
                alt={brand?.name || cleanSlug}
                className="h-14 w-14 rounded-xl border border-slate-200 object-contain p-1"
                fallback={null}
              />
            )}
            <div>
              <span
                className="inline-block rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-white"
                style={{ backgroundColor: accent }}
              >
                Brand Kit
              </span>
              <h1 className="mt-1 text-2xl font-bold tracking-tight">
                {brand?.name || cleanSlug}
              </h1>
              {kit.headline && (
                <p className="mt-1 text-sm text-slate-600">{kit.headline}</p>
              )}
            </div>
          </div>
          {websiteUrl && (
            <a
              href={websiteUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
            >
              Visit website ↗
            </a>
          )}
        </header>

        {kit.show_palette && (
          <section className="space-y-3">
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500">
              Visual Palette &amp; Typography
            </h2>
            {swatches.length ? (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                {swatches.map((swatch) => (
                  <div
                    key={swatch.label}
                    className="rounded-xl border border-slate-200 p-2 text-xs"
                  >
                    <div
                      className="h-12 w-full rounded-lg border border-slate-100"
                      style={{ backgroundColor: swatch.hex }}
                    />
                    <strong className="mt-2 block text-slate-800">
                      {swatch.label}
                    </strong>
                    <code className="text-[11px] text-slate-500">
                      {swatch.hex.toUpperCase()}
                    </code>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-slate-500">Palette colors not set yet.</p>
            )}
            {(identity?.heading_font || identity?.body_font || identity?.visual_style) && (
              <p className="text-xs text-slate-600">
                Typography: {identity?.heading_font || "—"} / {identity?.body_font || "—"}
                {identity?.visual_style ? ` · Style: ${identity.visual_style}` : ""}
              </p>
            )}
          </section>
        )}

        {kit.show_voice && (brand?.mission || brand?.vision || brand?.tone_of_voice) && (
          <section className="space-y-3 border-t border-slate-100 pt-5">
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500">
              Brand Voice &amp; Direction
            </h2>
            <dl className="grid gap-3 sm:grid-cols-2">
              {brand.tone_of_voice && (
                <div className="rounded-xl bg-slate-50 p-3">
                  <dt className="text-xs font-semibold text-slate-500">Tone of Voice</dt>
                  <dd className="mt-1 text-sm text-slate-800">{brand.tone_of_voice}</dd>
                </div>
              )}
              {brand.mission && (
                <div className="rounded-xl bg-slate-50 p-3">
                  <dt className="text-xs font-semibold text-slate-500">Mission</dt>
                  <dd className="mt-1 text-sm text-slate-800">{brand.mission}</dd>
                </div>
              )}
              {brand.vision && (
                <div className="rounded-xl bg-slate-50 p-3 sm:col-span-2">
                  <dt className="text-xs font-semibold text-slate-500">Vision</dt>
                  <dd className="mt-1 text-sm text-slate-800">{brand.vision}</dd>
                </div>
              )}
            </dl>
          </section>
        )}

        {kit.show_pillars && Array.isArray(brand?.content_pillars) && brand.content_pillars.length > 0 && (
          <section className="space-y-3 border-t border-slate-100 pt-5">
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500">
              Content Pillars
            </h2>
            <div className="flex flex-wrap gap-2">
              {brand.content_pillars.map((pillar, idx) => (
                <span
                  key={`${pillar}-${idx}`}
                  className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-semibold text-slate-800"
                >
                  {pillar}
                </span>
              ))}
            </div>
          </section>
        )}

        <footer className="border-t border-slate-100 pt-4 text-xs text-slate-400">
          Published via ARSTARCOM
        </footer>
      </article>
    </main>
  );
}
