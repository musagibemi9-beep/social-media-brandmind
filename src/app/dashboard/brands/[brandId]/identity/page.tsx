import Link from "next/link";
import { notFound } from "next/navigation";
import { getBrandIdentity } from "@/lib/brand/brand-identity-service";
import { createClient } from "@/lib/supabase/server";
import { saveBrandIdentityAction } from "./actions";

export default async function BrandIdentityPage({
  params,
  searchParams,
}: {
  params: Promise<{ brandId: string }>;
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  const { brandId } = await params;
  const query = await searchParams;
  const supabase = await createClient();

  const { data: brand } = await supabase
    .from("brands")
    .select("id, name, website_url")
    .eq("id", brandId)
    .maybeSingle();

  if (!brand) notFound();

  const identity = await getBrandIdentity(brandId);

  const colors = [
    ["primaryColor", "primary_color", "Primary color"],
    ["secondaryColor", "secondary_color", "Secondary color"],
    ["accentColor", "accent_color", "Accent color"],
    ["backgroundColor", "background_color", "Background color"],
    ["textColor", "text_color", "Text color"],
  ] as const;

  return (
    <main className="bm-brand-detail-page min-h-[calc(100vh-4.25rem)] bg-[radial-gradient(circle_at_78%_0%,rgba(124,58,237,.12),transparent_30rem),radial-gradient(circle_at_8%_20%,rgba(34,211,238,.05),transparent_25rem)] px-4 py-6 text-white sm:px-6 lg:px-8 lg:py-8">
      <div className="mx-auto max-w-[1180px]">
        <Link href="/dashboard/brands" className="text-xs font-semibold text-white/35 transition hover:text-white/70">
          ← Brand portfolio
        </Link>

        <div className="bm-brand-detail-hero mt-6 rounded-[28px] border border-white/[0.08] bg-[linear-gradient(135deg,rgba(124,58,237,.15),rgba(255,255,255,.025)_50%,rgba(34,211,238,.06))] p-6 shadow-[0_26px_80px_rgba(0,0,0,.18)] sm:p-8">
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-violet-200/35">Brand Identity</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-[-0.045em] sm:text-4xl">{brand.name}</h1>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-white/40">
            Define the visual system BrandMind will use in Content Studio.
          </p>
        </div>

        {query.saved === "1" && (
          <div className="mt-5 rounded-xl border border-emerald-300/15 bg-emerald-300/[0.07] p-4 text-sm text-emerald-200">
            Brand identity saved.
          </div>
        )}

        {query.error === "save" && (
          <div className="mt-5 rounded-xl border border-red-300/15 bg-red-400/[0.07] p-4 text-sm text-red-200">
            Brand identity could not be saved. Check the fields and try again.
          </div>
        )}

        <form
          action={saveBrandIdentityAction.bind(null, brandId)}
          className="mt-6 grid gap-5 lg:grid-cols-2"
        >
          <section className="rounded-[24px] border border-white/[0.08] bg-white/[0.025] p-6 shadow-[0_20px_60px_rgba(0,0,0,.13)]">
            <h2 className="text-lg font-semibold text-white/90">Color palette</h2>
            <p className="mt-1 text-sm leading-6 text-white/35">Use six-digit HEX values.</p>

            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              {colors.map(([name, field, label]) => (
                <label key={name} className="grid gap-2 text-xs font-semibold text-white/55">
                  {label}
                  <input
                    name={name}
                    defaultValue={identity?.[field] ?? ""}
                    placeholder="#005499"
                    className="rounded-xl border border-white/[0.09] bg-white/[0.035] px-3.5 py-3 font-mono text-sm font-normal text-white outline-none placeholder:text-white/20 transition focus:border-violet-300/40 focus:bg-white/[0.05]"
                  />
                </label>
              ))}
            </div>
          </section>

          <section className="rounded-xl border bg-white p-6 shadow-sm">
            <h2 className="text-lg font-semibold">Typography</h2>
            <p className="mt-1 text-sm text-zinc-500">
              Record the approved type system for future designs.
            </p>

            <div className="mt-5 grid gap-4">
              <label className="grid gap-2 text-sm font-medium">
                Heading font
                <input
                  name="headingFont"
                  defaultValue={identity?.heading_font ?? ""}
                  placeholder="e.g. Montserrat"
                  className="rounded-xl border border-white/[0.09] bg-white/[0.035] px-3.5 py-3 text-sm font-normal text-white outline-none placeholder:text-white/20 transition focus:border-violet-300/40 focus:bg-white/[0.05]"
                />
              </label>

              <label className="grid gap-2 text-sm font-medium">
                Body font
                <input
                  name="bodyFont"
                  defaultValue={identity?.body_font ?? ""}
                  placeholder="e.g. Montserrat"
                  className="rounded-lg border px-3 py-2"
                />
              </label>
            </div>
          </section>

          <section className="rounded-xl border bg-white p-6 shadow-sm lg:col-span-2">
            <h2 className="text-lg font-semibold">Logo & visual rules</h2>

            <div className="mt-5 grid gap-5">
              <label className="grid gap-2 text-sm font-medium">
                Logo URL
                <input
                  name="logoUrl"
                  defaultValue={identity?.logo_url ?? ""}
                  placeholder="https://..."
                  className="rounded-lg border px-3 py-2"
                />
              </label>

              <label className="grid gap-2 text-sm font-medium">
                Logo rules
                <textarea
                  name="logoRules"
                  defaultValue={identity?.logo_rules ?? ""}
                  placeholder="Approved logo usage, restrictions, clear space, etc."
                  className="min-h-24 rounded-xl border border-white/[0.09] bg-white/[0.035] px-3.5 py-3 text-sm font-normal leading-6 text-white outline-none placeholder:text-white/20 transition focus:border-violet-300/40 focus:bg-white/[0.05]"
                />
              </label>

              <label className="grid gap-2 text-sm font-medium">
                Visual style
                <textarea
                  name="visualStyle"
                  defaultValue={identity?.visual_style ?? ""}
                  placeholder="Describe the approved visual direction."
                  className="min-h-24 rounded-lg border px-3 py-2"
                />
              </label>

              <label className="grid gap-2 text-sm font-medium">
                Imagery rules
                <textarea
                  name="imageryRules"
                  defaultValue={identity?.imagery_rules ?? ""}
                  placeholder="What imagery should be used or avoided?"
                  className="min-h-24 rounded-lg border px-3 py-2"
                />
              </label>
            </div>
          </section>

          <div className="flex items-center justify-between rounded-2xl border border-white/[0.07] bg-white/[0.02] p-4 lg:col-span-2">
            <Link href="/dashboard/brands" className="text-sm font-medium text-zinc-600">
              Cancel
            </Link>
            <button
              type="submit"
              className="rounded-xl bg-white px-5 py-2.5 text-sm font-bold text-zinc-950 transition hover:bg-zinc-100"
            >
              Save brand identity
            </button>
          </div>
        </form>
      </div>
    </main>
  );
}
