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
    <label className="grid gap-2 text-sm font-medium">
      {label}
      <textarea name={name} defaultValue={value ?? ""} placeholder={placeholder} className="min-h-24 rounded-lg border px-3 py-2" />
    </label>
  );

  const listValue = (items: string[]) => items.join(", ");

  return (
    <main className="min-h-screen bg-zinc-50 px-6 py-10 text-zinc-900">
      <div className="mx-auto max-w-5xl">
        <Link href={`/dashboard/brands/${brandId}`} className="text-sm font-medium text-zinc-600">← Brand Brain</Link>
        <div className="mt-8">
          <p className="text-sm font-medium uppercase tracking-wide text-zinc-500">Brand Profile</p>
          <h1 className="mt-1 text-3xl font-semibold">{brand.name}</h1>
          <p className="mt-2 max-w-2xl text-zinc-600">This is the strategic source of truth BrandMind will use when generating future content.</p>
        </div>
        {query.error === "save" && <div className="mt-6 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">The profile could not be saved. Check the fields and try again.</div>}
        <form action={saveBrandProfileAction.bind(null, brandId)} className="mt-8 grid gap-6 lg:grid-cols-2">
          <section className="rounded-xl border bg-white p-6 shadow-sm lg:col-span-2">
            <h2 className="text-lg font-semibold">Strategy</h2>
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
              <label className="grid gap-2 text-sm font-medium">Values<input name="values" defaultValue={listValue(brand.values)} placeholder="Value 1, Value 2" className="rounded-lg border px-3 py-2" /></label>
              <label className="grid gap-2 text-sm font-medium">Content pillars<input name="contentPillars" defaultValue={listValue(brand.content_pillars)} placeholder="Pillar 1, Pillar 2" className="rounded-lg border px-3 py-2" /></label>
              <label className="grid gap-2 text-sm font-medium">Preferred vocabulary<input name="preferredVocabulary" defaultValue={listValue(brand.preferred_vocabulary)} placeholder="Terms BrandMind should prefer" className="rounded-lg border px-3 py-2" /></label>
              <label className="grid gap-2 text-sm font-medium">Prohibited vocabulary<input name="prohibitedVocabulary" defaultValue={listValue(brand.prohibited_vocabulary)} placeholder="Terms BrandMind should avoid" className="rounded-lg border px-3 py-2" /></label>
            </div>
          </section>
          <div className="flex items-center justify-between lg:col-span-2">
            <Link href={`/dashboard/brands/${brandId}`} className="text-sm font-medium text-zinc-600">Cancel</Link>
            <button type="submit" className="rounded-lg bg-zinc-900 px-5 py-2.5 text-sm font-semibold text-white">Save Brand Profile</button>
          </div>
        </form>
      </div>
    </main>
  );
}
