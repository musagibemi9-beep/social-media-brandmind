import { notFound } from "next/navigation";
import SafeImage from "@/components/safe-image";
import { createClient } from "@/lib/supabase/server";
import {
  normalizeGrowthSlug,
  normalizeHexColor,
  parseLinkPageItems,
  sanitizeSafePublicHref,
} from "@/lib/growth/growth-validation";
import { trackPublicPageView } from "@/lib/growth/public-page-view-server";

export const dynamic = "force-dynamic";

export default async function PublicLinkPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const cleanSlug = normalizeGrowthSlug(slug);
  if (!cleanSlug) notFound();

  const supabase = await createClient();
  const { data: page, error } = await supabase
    .from("arstar_link_pages")
    .select("id,slug,title,bio,avatar_url,theme,links,is_public,views")
    .eq("slug", cleanSlug)
    .eq("is_public", true)
    .maybeSingle();

  if (error || !page) notFound();

  await trackPublicPageView("link", cleanSlug);

  const theme =
    page.theme && typeof page.theme === "object" && !Array.isArray(page.theme)
      ? (page.theme as Record<string, unknown>)
      : {};
  const bg = normalizeHexColor(theme.bg, "#0B0614");
  const fg = normalizeHexColor(theme.fg, "#FFFFFF");
  const accent = normalizeHexColor(theme.accent, "#FF8A00");
  const avatarUrl = sanitizeSafePublicHref(page.avatar_url);
  const links = parseLinkPageItems(page.links);

  return (
    <main
      className="min-h-screen px-4 py-12"
      style={{ backgroundColor: bg, color: fg }}
    >
      <div className="mx-auto flex max-w-md flex-col items-center space-y-6 text-center">
        {avatarUrl && (
          <SafeImage
            src={avatarUrl}
            alt={page.title || cleanSlug}
            className="h-20 w-20 rounded-full border-2 object-cover"
            style={{ borderColor: accent }}
            fallback={null}
          />
        )}
        <div className="space-y-2">
          <h1 className="text-2xl font-bold tracking-tight">
            {page.title || cleanSlug}
          </h1>
          {page.bio && (
            <p className="text-sm leading-6 opacity-80">{page.bio}</p>
          )}
        </div>

        <nav aria-label="Links" className="w-full space-y-3">
          {links.length ? (
            links.map((item, idx) => (
              <a
                key={`${item.url}-${idx}`}
                href={item.url}
                target="_blank"
                rel="noopener noreferrer"
                className="block w-full rounded-xl border px-5 py-3.5 text-sm font-semibold transition hover:opacity-90"
                style={{
                  borderColor: accent,
                  backgroundColor: "rgba(255,255,255,0.06)",
                  color: fg,
                }}
              >
                <span className="block">{item.label}</span>
                {item.note && (
                  <span className="mt-0.5 block text-xs font-normal opacity-75">
                    {item.note}
                  </span>
                )}
              </a>
            ))
          ) : (
            <p className="text-xs opacity-70">No links published yet.</p>
          )}
        </nav>

        <footer className="pt-6 text-[11px] opacity-60">
          Powered by ARSTARCOM
        </footer>
      </div>
    </main>
  );
}
