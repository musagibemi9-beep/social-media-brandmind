import Link from "next/link";
import { notFound } from "next/navigation";
import { getBrandBrainOverview } from "@/lib/brand/brand-brain-service";

export default async function BrandBrainPage({ params }: { params: Promise<{ brandId: string }> }) {
  const { brandId } = await params;
  let overview;
  try { overview = await getBrandBrainOverview(brandId); } catch (error) { if (error instanceof Error && error.message === "Brand not found.") notFound(); throw error; }
  const { brand, identity, completeness } = overview;
  return (
    <main className="bm-brand-detail-page min-h-[calc(100vh-4.25rem)] bg-[radial-gradient(circle_at_78%_0%,rgba(124,58,237,.12),transparent_30rem),radial-gradient(circle_at_8%_20%,rgba(34,211,238,.05),transparent_25rem)] px-4 py-6 text-white sm:px-6 lg:px-8 lg:py-8">
      <div className="mx-auto max-w-[1480px]">
        <Link href="/dashboard/brands" className="text-xs font-semibold text-white/35 transition hover:text-white/70">← Brand portfolio</Link>
        <header className="bm-brand-detail-hero mt-6 flex flex-wrap items-start justify-between gap-5 rounded-[30px] border border-white/[0.08] bg-[linear-gradient(135deg,rgba(124,58,237,.16),rgba(255,255,255,.025)_48%,rgba(34,211,238,.06))] p-6 shadow-[0_28px_90px_rgba(0,0,0,.2)] sm:p-8">
          <div><p className="text-[10px] font-bold uppercase tracking-[0.2em] text-violet-200/35">Brand Brain</p><h1 className="mt-2 text-3xl font-semibold tracking-[-0.045em] sm:text-4xl">{brand.name}</h1><div className="mt-3 flex flex-wrap items-center gap-3 text-sm text-white/35"><span className="rounded-full border border-white/10 bg-white/[0.045] px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-white/40">{brand.status}</span>{brand.website_url && <span>{brand.website_url}</span>}</div></div>
          <div className="rounded-2xl border border-white/[0.08] bg-white/[0.035] px-5 py-4 shadow-[0_18px_50px_rgba(0,0,0,.14)]"><p className="text-[10px] font-bold uppercase tracking-[0.18em] text-white/30">Brain completeness</p><p className="mt-1 text-3xl font-bold text-white/90">{completeness.overall}%</p></div>
        </header>
        <section className="mt-6 grid gap-4 md:grid-cols-4">
          <ScoreCard title="Brand Profile" score={completeness.profile} href={`/dashboard/brands/${brand.id}/profile`} />
          <ScoreCard title="Brand Identity" score={completeness.identity} href={`/dashboard/brands/${brand.id}/identity`} />
          <ScoreCard title="Website Intelligence" score={brand.website_url ? 0 : 0} href={`/dashboard/brands/${brand.id}/intelligence`} />
          <div className="rounded-[22px] border border-white/[0.08] bg-white/[0.025] p-5 shadow-[0_18px_50px_rgba(0,0,0,.12)]"><p className="text-sm font-semibold text-white/75">Knowledge</p><p className="mt-2 text-2xl font-bold text-white/90">Preparing</p><p className="mt-1 text-sm text-white/35">Approved knowledge is the trusted source for future AI content.</p><Link href={`/dashboard/brands/${brand.id}/knowledge`} className="mt-4 inline-flex text-xs font-semibold text-violet-200/65 transition hover:text-violet-100">Open Knowledge →</Link></div>
        </section>
        <section className="mt-6 grid gap-6 lg:grid-cols-2">
          <section className="rounded-[24px] border border-white/[0.08] bg-white/[0.025] p-6 shadow-[0_20px_60px_rgba(0,0,0,.13)]"><h2 className="text-lg font-semibold">Brand foundation</h2><div className="mt-5 grid gap-5"><Info label="Mission" value={brand.mission} /><Info label="Vision" value={brand.vision} /><Info label="Audience" value={brand.audience} /><Info label="Positioning" value={brand.positioning} /><Info label="Tone of voice" value={brand.tone_of_voice} /></div></section>
          <section className="rounded-xl border bg-white p-6 shadow-sm"><h2 className="text-lg font-semibold">Approved identity</h2>{identity ? <div className="mt-5 grid gap-4 sm:grid-cols-2"><Info label="Primary color" value={identity.primary_color} /><Info label="Secondary color" value={identity.secondary_color} /><Info label="Accent color" value={identity.accent_color} /><Info label="Heading font" value={identity.heading_font} /><Info label="Body font" value={identity.body_font} /><Info label="Visual style" value={identity.visual_style} /></div> : <p className="mt-4 text-sm text-zinc-500">No identity has been recorded yet.</p>}</section>
        </section>
        <section className="mt-6 rounded-[24px] border border-white/[0.08] bg-white/[0.025] p-6 shadow-[0_20px_60px_rgba(0,0,0,.13)]"><div className="flex flex-wrap items-center justify-between gap-4"><div><h2 className="text-lg font-semibold">Build your Brand Brain</h2><p className="mt-1 text-sm text-zinc-500">Start with your profile and identity, then scan your public website to discover evidence for review.</p></div><div className="flex flex-wrap gap-3"><Link href={`/dashboard/brands/${brand.id}/intelligence`} className="rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-zinc-950 transition hover:bg-zinc-100">Scan Website</Link><Link href={`/dashboard/brands/${brand.id}/profile`} className="rounded-xl border border-white/[0.09] bg-white/[0.04] px-4 py-2.5 text-sm font-semibold text-white/65 transition hover:bg-white/[0.08] hover:text-white">Complete Profile</Link></div></div></section>
      </div>
    </main>
  );
}

function ScoreCard({ title, score, href }: { title: string; score: number; href: string }) { return <Link href={href} className="group rounded-[22px] border border-white/[0.08] bg-white/[0.025] p-5 shadow-[0_18px_50px_rgba(0,0,0,.12)] transition hover:-translate-y-0.5 hover:border-white/[0.14] hover:bg-white/[0.04]"><p className="text-sm font-semibold">{title}</p><p className="mt-2 text-2xl font-bold text-white/70">{score}%</p><div className="mt-3 h-2 overflow-hidden rounded-full bg-white/[0.07]"><div className="h-full rounded-full bg-gradient-to-r from-violet-300 to-cyan-200" style={{ width: `${score}%` }} /></div><p className="mt-3 text-xs font-semibold text-white/35">Open →</p></Link>; }
function Info({ label, value }: { label: string; value: string | null }) { return <div><p className="text-[10px] font-bold uppercase tracking-[0.18em] text-white/30">{label}</p><p className="mt-1 text-sm leading-6 text-white/55">{value || "Not defined yet."}</p></div>; }
