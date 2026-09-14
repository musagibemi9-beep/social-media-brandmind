import Link from "next/link";
import { notFound } from "next/navigation";
import { getBrandBrainOverview } from "@/lib/brand/brand-brain-service";

export default async function BrandBrainPage({
  params,
}: {
  params: Promise<{ brandId: string }>;
}) {
  const { brandId } = await params;
  let overview;

  try {
    overview = await getBrandBrainOverview(brandId);
  } catch (error) {
    if (error instanceof Error && error.message === "Brand not found.") notFound();
    throw error;
  }

  const { brand, identity, completeness } = overview;

  return (
    <main className="min-h-screen bg-zinc-50 px-6 py-10 text-zinc-900">
      <div className="mx-auto max-w-6xl">
        <Link href="/dashboard/brands" className="text-sm font-medium text-zinc-600">
          ← Brand portfolio
        </Link>

        <header className="mt-8 flex flex-wrap items-start justify-between gap-5">
          <div>
            <p className="text-sm font-medium uppercase tracking-wide text-zinc-500">Brand Brain</p>
            <h1 className="mt-1 text-3xl font-semibold">{brand.name}</h1>
            <div className="mt-2 flex flex-wrap items-center gap-3 text-sm text-zinc-600">
              <span className="rounded-full bg-zinc-200 px-3 py-1 capitalize">{brand.status}</span>
              {brand.website_url && <span>{brand.website_url}</span>}
            </div>
          </div>
          <div className="rounded-xl border bg-white px-5 py-4 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-wide text-zinc-500">Brain completeness</p>
            <p className="mt-1 text-3xl font-bold">{completeness.overall}%</p>
          </div>
        </header>

        <section className="mt-8 grid gap-4 md:grid-cols-3">
          <ScoreCard title="Brand Profile" score={completeness.profile} href={`/dashboard/brands/${brand.id}/profile`} />
          <ScoreCard title="Brand Identity" score={completeness.identity} href={`/dashboard/brands/${brand.id}/identity`} />
          <div className="rounded-xl border bg-white p-5 shadow-sm">
            <p className="text-sm font-semibold">Knowledge</p>
            <p className="mt-2 text-2xl font-bold">Preparing</p>
            <p className="mt-1 text-sm text-zinc-500">Approved knowledge will become the trusted source for future AI content.</p>
            <Link href={`/dashboard/brands/${brand.id}/knowledge`} className="mt-4 inline-flex text-sm font-semibold text-zinc-900">
              Open Knowledge →
            </Link>
          </div>
        </section>

        <section className="mt-8 grid gap-6 lg:grid-cols-2">
          <section className="rounded-xl border bg-white p-6 shadow-sm">
            <h2 className="text-lg font-semibold">Brand foundation</h2>
            <div className="mt-5 grid gap-5">
              <Info label="Mission" value={brand.mission} />
              <Info label="Vision" value={brand.vision} />
              <Info label="Audience" value={brand.audience} />
              <Info label="Positioning" value={brand.positioning} />
              <Info label="Tone of voice" value={brand.tone_of_voice} />
            </div>
          </section>

          <section className="rounded-xl border bg-white p-6 shadow-sm">
            <h2 className="text-lg font-semibold">Approved identity</h2>
            {identity ? (
              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <Info label="Primary color" value={identity.primary_color} />
                <Info label="Secondary color" value={identity.secondary_color} />
                <Info label="Accent color" value={identity.accent_color} />
                <Info label="Heading font" value={identity.heading_font} />
                <Info label="Body font" value={identity.body_font} />
                <Info label="Visual style" value={identity.visual_style} />
              </div>
            ) : (
              <p className="mt-4 text-sm text-zinc-500">No identity has been recorded yet.</p>
            )}
          </section>
        </section>

        <section className="mt-8 rounded-xl border bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-semibold">Brand intelligence roadmap</h2>
              <p className="mt-1 text-sm text-zinc-500">Brand Brain will combine approved profile, identity, and knowledge before future AI generation.</p>
            </div>
            <Link href={`/dashboard/brands/${brand.id}/profile`} className="rounded-lg bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-white">
              Complete Profile
            </Link>
          </div>
        </section>
      </div>
    </main>
  );
}

function ScoreCard({ title, score, href }: { title: string; score: number; href: string }) {
  return (
    <Link href={href} className="rounded-xl border bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
      <p className="text-sm font-semibold">{title}</p>
      <p className="mt-2 text-2xl font-bold">{score}%</p>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-zinc-100">
        <div className="h-full rounded-full bg-zinc-900" style={{ width: `${score}%` }} />
      </div>
      <p className="mt-3 text-sm font-semibold">Open →</p>
    </Link>
  );
}

function Info({ label, value }: { label: string; value: string | null }) {
  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-wide text-zinc-500">{label}</p>
      <p className="mt-1 text-sm leading-6 text-zinc-800">{value || "Not defined yet."}</p>
    </div>
  );
}
