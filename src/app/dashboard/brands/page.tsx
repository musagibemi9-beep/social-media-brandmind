import Link from "next/link";
import { createBrandAction } from "./actions";
import { listMyWorkspacesAndBrands } from "@/lib/workspaces/workspace-service";

export default async function BrandsPage() {
  const workspaces = await listMyWorkspacesAndBrands();

  return (
    <main className="bm-brands-page min-h-[calc(100vh-4.25rem)] bg-[radial-gradient(circle_at_80%_0%,rgba(124,58,237,.13),transparent_30rem),radial-gradient(circle_at_8%_25%,rgba(34,211,238,.06),transparent_25rem)] px-4 py-6 text-white sm:px-6 lg:px-8 lg:py-8">
      <div className="mx-auto max-w-[1480px]">
        <header className="relative overflow-hidden rounded-[30px] border border-white/[0.09] bg-[linear-gradient(135deg,rgba(124,58,237,.18),rgba(255,255,255,.035)_46%,rgba(34,211,238,.08))] p-6 shadow-[0_28px_90px_rgba(0,0,0,.22)] sm:p-8">
          <div className="absolute -right-24 -top-28 h-72 w-72 rounded-full bg-violet-400/15 blur-3xl" />
          <div className="absolute -bottom-36 left-1/3 h-72 w-72 rounded-full bg-cyan-300/10 blur-3xl" />
          <div className="relative">
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/35">Brand intelligence</p>
            <h1 className="mt-2 text-3xl font-semibold tracking-[-0.045em] sm:text-4xl">Brands</h1>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-white/45">
              Give BrandMind the facts it needs to understand each brand, its audience and its communication context.
            </p>
          </div>
        </header>

        <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1.05fr)_minmax(360px,.95fr)]">
          <section className="rounded-[26px] border border-white/[0.08] bg-white/[0.025] p-5 shadow-[0_22px_70px_rgba(0,0,0,.14)] sm:p-6">
            <div className="border-b border-white/[0.07] pb-5">
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-violet-200/35">Brand foundation</p>
              <h2 className="mt-1 text-xl font-semibold">Create a brand</h2>
              <p className="mt-2 text-sm leading-6 text-white/35">These details become part of BrandMind&apos;s communication context.</p>
            </div>

            <form action={createBrandAction} className="mt-6 grid gap-4">
              <Field label="Brand name *"><input name="name" required autoFocus className={inputClass} placeholder="e.g. Photex Media" /></Field>
              <Field label="Website (optional)"><input name="websiteUrl" type="url" className={inputClass} placeholder="https://example.com" /></Field>
              <details className="group rounded-2xl border border-white/[0.08] bg-white/[0.02] p-4">
                <summary className="cursor-pointer list-none text-sm font-semibold text-white/75 marker:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-300">
                  <span className="flex items-center justify-between gap-3">
                    Add brand details <span className="text-xs font-medium text-white/35">Optional · can be added later</span>
                    <span className="text-white/45 transition group-open:rotate-180">⌄</span>
                  </span>
                </summary>
                <p className="mt-3 text-xs leading-5 text-white/35">These details help BrandMind write in your brand’s voice. Skip them for now if you’re not sure.</p>
                <div className="mt-4 grid gap-4">
                  <TextAreaField label="Mission" name="mission" />
                  <TextAreaField label="Vision" name="vision" />
                  <TextAreaField label="Audience" name="audience" />
                  <TextAreaField label="Positioning" name="positioning" />
                  <TextAreaField label="Tone of voice" name="toneOfVoice" />
                  <Field label="Values"><input name="values" placeholder="e.g. Trust, creativity" className={inputClass} /></Field>
                  <Field label="Content pillars"><input name="contentPillars" placeholder="e.g. Education, stories" className={inputClass} /></Field>
                </div>
              </details>
              <button type="submit" className="mt-2 rounded-xl bg-white px-5 py-3 text-sm font-bold text-zinc-950 shadow-[0_10px_30px_rgba(255,255,255,.07)] transition hover:-translate-y-0.5 hover:bg-zinc-100">
                Create brand
              </button>
            </form>
          </section>

          <section>
            <div className="flex items-end justify-between gap-4">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/30">Workspace portfolio</p>
                <h2 className="mt-1 text-xl font-semibold">Your brands</h2>
              </div>
              <span className="text-xs font-semibold text-white/25">
                {workspaces.reduce((total, workspace) => total + workspace.brands.length, 0)} brands
              </span>
            </div>

            <div className="mt-4 grid gap-4">
              {workspaces.length === 0 ? (
                <div className="rounded-[24px] border border-dashed border-white/10 bg-white/[0.02] p-8 text-center text-sm text-white/35">
                  No brands yet.
                </div>
              ) : (
                workspaces.flatMap((workspace) =>
                  workspace.brands.map((brand) => (
                    <article key={brand.id} className="group relative overflow-hidden rounded-[24px] border border-white/[0.08] bg-white/[0.025] p-5 transition hover:-translate-y-0.5 hover:border-white/[0.14] hover:bg-white/[0.04] hover:shadow-[0_22px_60px_rgba(0,0,0,.18)]">
                      <div className="absolute -right-10 -top-10 h-28 w-28 rounded-full bg-violet-400/10 blur-3xl transition group-hover:bg-violet-400/20" />
                      <div className="relative">
                        <div className="flex items-start justify-between gap-4">
                          <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/10 bg-gradient-to-br from-violet-300/20 to-cyan-300/10 text-sm font-black">
                            {brand.name.slice(0, 1).toUpperCase()}
                          </div>
                          <span className="rounded-full border border-white/10 bg-white/[0.045] px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-white/35">
                            {brand.status}
                          </span>
                        </div>
                        <h3 className="mt-5 text-lg font-semibold text-white/90">{brand.name}</h3>
                        {brand.website_url && <p className="mt-1 truncate text-sm text-white/30">{brand.website_url}</p>}
                        <div className="mt-5 grid gap-2 sm:grid-cols-2">
                          <Link href={`/dashboard/brands/${brand.id}`} className="rounded-xl bg-white px-4 py-2.5 text-center text-xs font-bold text-zinc-950 transition hover:bg-zinc-100">Open Brand Brain</Link>
                          <Link href={`/dashboard/brands/${brand.id}/content-studio`} className="rounded-xl border border-white/[0.09] bg-white/[0.04] px-4 py-2.5 text-center text-xs font-semibold text-white/65 transition hover:bg-white/[0.08] hover:text-white">Content Studio</Link>
                          <Link href={`/dashboard/brands/${brand.id}/intelligence`} className="rounded-xl border border-white/[0.08] px-4 py-2.5 text-center text-xs font-semibold text-white/45 transition hover:bg-white/[0.05] hover:text-white">Website Intelligence</Link>
                          <Link href={`/dashboard/brands/${brand.id}/identity`} className="rounded-xl border border-white/[0.08] px-4 py-2.5 text-center text-xs font-semibold text-white/45 transition hover:bg-white/[0.05] hover:text-white">Brand Identity</Link>
                        </div>
                      </div>
                    </article>
                  ))
                )
              )}
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}

const inputClass = "rounded-xl border border-white/[0.09] bg-white/[0.035] px-3.5 py-3 text-sm text-white outline-none placeholder:text-white/20 transition focus:border-violet-300/40 focus:bg-white/[0.05]";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="grid gap-2 text-xs font-semibold text-white/55">{label}{children}</label>;
}

function TextAreaField({ label, name }: { label: string; name: string }) {
  return (
    <Field label={label}>
      <textarea name={name} className={`${inputClass} min-h-20 resize-y leading-6`} />
    </Field>
  );
}
