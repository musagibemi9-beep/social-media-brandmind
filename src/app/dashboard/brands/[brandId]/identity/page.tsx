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
    <main className="min-h-screen bg-zinc-50 px-6 py-10 text-zinc-900">
      <div className="mx-auto max-w-5xl">
        <Link href="/dashboard/brands" className="text-sm font-medium text-zinc-600">
          ← Brand portfolio
        </Link>

        <div className="mt-8">
          <p className="text-sm font-medium text-zinc-500">Brand Identity</p>
          <h1 className="mt-1 text-3xl font-semibold">{brand.name}</h1>
          <p className="mt-2 text-zinc-600">
            Define the visual system BrandMind will use in Content Studio.
          </p>
        </div>

        {query.saved === "1" && (
          <div className="mt-6 rounded-lg border border-green-200 bg-green-50 p-4 text-sm text-green-800">
            Brand identity saved.
          </div>
        )}

        {query.error === "save" && (
          <div className="mt-6 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
            Brand identity could not be saved. Check the fields and try again.
          </div>
        )}

        <form
          action={saveBrandIdentityAction.bind(null, brandId)}
          className="mt-8 grid gap-6 lg:grid-cols-2"
        >
          <section className="rounded-xl border bg-white p-6 shadow-sm">
            <h2 className="text-lg font-semibold">Color palette</h2>
            <p className="mt-1 text-sm text-zinc-500">Use six-digit HEX values.</p>

            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              {colors.map(([name, field, label]) => (
                <label key={name} className="grid gap-2 text-sm font-medium">
                  {label}
                  <input
                    name={name}
                    defaultValue={identity?.[field] ?? ""}
                    placeholder="#005499"
                    className="rounded-lg border px-3 py-2 font-mono"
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
                  className="rounded-lg border px-3 py-2"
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
                  className="min-h-24 rounded-lg border px-3 py-2"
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

          <div className="flex items-center justify-between lg:col-span-2">
            <Link href="/dashboard/brands" className="text-sm font-medium text-zinc-600">
              Cancel
            </Link>
            <button
              type="submit"
              className="rounded-lg bg-zinc-900 px-5 py-2.5 text-sm font-semibold text-white"
            >
              Save brand identity
            </button>
          </div>
        </form>
      </div>
    </main>
  );
}
