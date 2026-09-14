import Link from "next/link";
import { createBrandAction } from "./actions";
import { listMyWorkspacesAndBrands } from "@/lib/workspaces/workspace-service";

export default async function BrandsPage() {
  const workspaces = await listMyWorkspacesAndBrands();

  return (
    <main className="min-h-screen bg-zinc-50 px-6 py-10 text-zinc-900">
      <div className="mx-auto max-w-6xl">
        <Link href="/dashboard" className="text-sm font-medium text-zinc-600">
          ← Dashboard
        </Link>

        <div className="mt-8">
          <p className="text-sm font-medium text-zinc-500">Brand Brain</p>
          <h1 className="mt-1 text-3xl font-semibold">Create a brand</h1>
          <p className="mt-2 max-w-2xl text-zinc-600">
            Start with the approved facts BrandMind will use as the foundation
            for future content generation.
          </p>
        </div>

        <div className="mt-8 grid gap-8 lg:grid-cols-[1.1fr_0.9fr]">
          <section className="rounded-xl border bg-white p-6 shadow-sm">
            <form action={createBrandAction} className="grid gap-4">
              <label className="grid gap-2 text-sm font-medium">
                Brand name *
                <input name="name" required className="rounded-lg border px-3 py-2" />
              </label>

              <label className="grid gap-2 text-sm font-medium">
                Website
                <input name="websiteUrl" type="url" className="rounded-lg border px-3 py-2" />
              </label>

              <label className="grid gap-2 text-sm font-medium">
                Mission
                <textarea name="mission" className="min-h-20 rounded-lg border px-3 py-2" />
              </label>

              <label className="grid gap-2 text-sm font-medium">
                Vision
                <textarea name="vision" className="min-h-20 rounded-lg border px-3 py-2" />
              </label>

              <label className="grid gap-2 text-sm font-medium">
                Audience
                <textarea name="audience" className="min-h-20 rounded-lg border px-3 py-2" />
              </label>

              <label className="grid gap-2 text-sm font-medium">
                Positioning
                <textarea name="positioning" className="min-h-20 rounded-lg border px-3 py-2" />
              </label>

              <label className="grid gap-2 text-sm font-medium">
                Tone of voice
                <textarea name="toneOfVoice" className="min-h-20 rounded-lg border px-3 py-2" />
              </label>

              <label className="grid gap-2 text-sm font-medium">
                Values
                <input name="values" placeholder="Value 1, Value 2" className="rounded-lg border px-3 py-2" />
              </label>

              <label className="grid gap-2 text-sm font-medium">
                Content pillars
                <input name="contentPillars" placeholder="Pillar 1, Pillar 2" className="rounded-lg border px-3 py-2" />
              </label>

              <button
                type="submit"
                className="mt-2 rounded-lg bg-zinc-900 px-5 py-2.5 text-sm font-semibold text-white"
              >
                Create brand
              </button>
            </form>
          </section>

          <section>
            <p className="text-sm font-medium text-zinc-500">Your brands</p>
            <h2 className="mt-1 text-2xl font-semibold">Brand portfolio</h2>

            <div className="mt-5 grid gap-4">
              {workspaces.length === 0 ? (
                <div className="rounded-xl border bg-white p-6 text-sm text-zinc-600">
                  No brands yet.
                </div>
              ) : (
                workspaces.flatMap((workspace) =>
                  workspace.brands.map((brand) => (
                    <article
                      key={brand.id}
                      className="rounded-xl border bg-white p-5 shadow-sm"
                    >
                      <h3 className="text-lg font-semibold">{brand.name}</h3>
                      {brand.website_url && (
                        <p className="mt-1 text-sm text-zinc-500">{brand.website_url}</p>
                      )}
                      <p className="mt-1 text-sm text-zinc-500">{brand.status}</p>

                      <div className="mt-4 flex flex-wrap gap-3">
                        <Link
                          href={`/dashboard/brands/${brand.id}/identity`}
                          className="rounded-lg bg-zinc-900 px-4 py-2 text-sm font-semibold text-white"
                        >
                          Brand Identity
                        </Link>
                      </div>
                    </article>
                  )),
                )
              )}
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}
