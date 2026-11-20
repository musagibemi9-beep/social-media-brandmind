import Link from "next/link";
import { notFound } from "next/navigation";
import { getBrandProfile } from "@/lib/brand/brand-profile-service";
import { saveBrandProfileAction } from "./actions";

export default async function BrandProfilePage({
  params,
  searchParams,
}: {
  params: Promise<{ brandId: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { brandId } = await params;
  const query = await searchParams;
  let brand;
  try {
    brand = await getBrandProfile(brandId);
  } catch (error) {
    if (error instanceof Error && error.message === "Brand not found.") notFound();
    throw error;
  }

  const input = (name: string, label: string, value: string | null, placeholder: string) => (
    <label className="grid gap-2 text-xs font-semibold text-white/55">
      {label}
      <textarea name={name} defaultValue={value ?? ""} placeholder={placeholder} className="min-h-24 rounded-xl border border-white/[0.09] bg-white/[0.035] px-3.5 py-3 text-sm font-normal leading-6 text-white outline-none placeholder:text-white/20 transition focus:border-violet-300/40 focus:bg-white/[0.05]" />
    </label>
  );

  const listValue = (items: string[]) => items.join(", ");

  return (
    <main className="bm-brand-detail-page min-h-[calc(100vh-4.25rem)] bg-[radial-gradient(circle_at_78%_0%,rgba(124,58,237,.12),transparent_30rem),radial-gradient(circle_at_8%_20%,rgba(34,211,238,.05),transparent_25rem)] px-4 py-6 text-white sm:px-6 lg:px-8 lg:py-8">
      <div className="mx-auto max-w-[1180px]">
        <Link href={`/dashboard/brands/${brandId}`} className="text-xs font-semibold text-white/35 transition hover:text-white/70">← Brand Brain</Link>
        <div className="bm-brand-detail-hero mt-6 rounded-[28px] border border-white/[0.08] bg-[linear-gradient(135deg,rgba(124,58,237,.15),rgba(255,255,255,.025)_50%,rgba(34,211,238,.06))] p-6 shadow-[0_26px_80px_rgba(0,0,0,.18)] sm:p-8">
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-violet-200/35">Brand Profile</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-[-0.045em] sm:text-4xl">{brand.name}</h1>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-white/40">This is the strategic source of truth BrandMind will use when generating future content.</p>
        </div>
        {query.error === "save" && <div className="mt-5 rounded-xl border border-red-300/15 bg-red-400/[0.07] p-4 text-sm text-red-200">The profile could not be saved. Check the fields and try again.</div>}
        <form action={saveBrandProfileAction.bind(null, brandId)} className="mt-6 grid gap-5 lg:grid-cols-2">
          <section className="rounded-md border border-slate-200 bg-white p-5 lg:col-span-2"><h2 className="text-base font-semibold text-slate-900">Website</h2><p className="mt-1 text-xs text-slate-600">Add your website to keep brand research connected. This does not give BrandMind control of the site.</p><label className="mt-3 grid gap-1 text-sm font-medium text-slate-700">Website URL<input type="url" name="websiteUrl" placeholder="https://example.com" defaultValue={brand.website_url ?? ""} className="rounded-md border border-slate-300 bg-white p-2.5 text-sm text-slate-900" /></label></section>
          <section className="rounded-[24px] border border-white/[0.08] bg-white/[0.025] p-6 shadow-[0_20px_60px_rgba(0,0,0,.13)] lg:col-span-2">
            <h2 className="text-lg font-semibold text-white/90">Strategy</h2>
            <div className="mt-5 grid gap-5 lg:grid-cols-2">
              {input("mission", "Mission", brand.mission, "Why does this brand exist?")}
              {input("vision", "Vision", brand.vision, "What future is the brand working toward?")}
              {input("audience", "Audience", brand.audience, "Who is this brand serving?")}
              {input("positioning", "Positioning", brand.positioning, "What makes this brand distinct?")}
              {input("toneOfVoice", "Tone of voice", brand.tone_of_voice, "How should BrandMind sound?")}
            </div>
          </section>
          <section className="rounded-xl border bg-white p-6 shadow-sm lg:col-span-2">
            <h2 className="text-lg font-semibold">Language & content</h2>
            <div className="mt-5 grid gap-5">
              <label className="grid gap-2 text-sm font-medium">Values<input name="values" defaultValue={listValue(brand.values)} placeholder="Value 1, Value 2" className="rounded-xl border border-white/[0.09] bg-white/[0.035] px-3.5 py-3 text-sm font-normal text-white outline-none placeholder:text-white/20 transition focus:border-violet-300/40 focus:bg-white/[0.05]" /></label>
              <label className="grid gap-2 text-sm font-medium">Content pillars<input name="contentPillars" defaultValue={listValue(brand.content_pillars)} placeholder="Pillar 1, Pillar 2" className="rounded-lg border px-3 py-2" /></label>
              <label className="grid gap-2 text-sm font-medium">Preferred vocabulary<input name="preferredVocabulary" defaultValue={listValue(brand.preferred_vocabulary)} placeholder="Terms BrandMind should prefer" className="rounded-lg border px-3 py-2" /></label>
              <label className="grid gap-2 text-sm font-medium">Prohibited vocabulary<input name="prohibitedVocabulary" defaultValue={listValue(brand.prohibited_vocabulary)} placeholder="Terms BrandMind should avoid" className="rounded-lg border px-3 py-2" /></label>
            </div>
          </section>
          <div className="flex items-center justify-between rounded-2xl border border-white/[0.07] bg-white/[0.02] p-4 lg:col-span-2">
            <Link href={`/dashboard/brands/${brandId}`} className="text-sm font-medium text-zinc-600">Cancel</Link>
            <button type="submit" className="rounded-xl bg-white px-5 py-2.5 text-sm font-bold text-zinc-950 transition hover:bg-zinc-100">Save Brand Profile</button>
          </div>
        </form>
      </div>
    </main>
  );
}
