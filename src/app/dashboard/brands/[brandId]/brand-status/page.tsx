import Link from "next/link";

export default async function BrandStatusPage({
  params,
}: {
  params: Promise<{ brandId: string }>;
}) {
  const { brandId } = await params;

  return (
    <main className="min-h-[calc(100vh-4.25rem)] bg-[radial-gradient(circle_at_78%_0%,rgba(124,58,237,.14),transparent_30rem),radial-gradient(circle_at_10%_20%,rgba(34,211,238,.05),transparent_25rem)] px-4 py-8 text-white sm:px-6 lg:px-8">
      <div className="mx-auto max-w-4xl"><div className="mb-6">
        <Link href={`/dashboard/brands/${brandId}`} className="text-xs font-semibold text-white/35 transition hover:text-white/70">
          ← Back to brand
        </Link>
      </div>
      <section className="rounded-[28px] border border-white/[0.08] bg-[linear-gradient(135deg,rgba(124,58,237,.16),rgba(255,255,255,.025)_52%,rgba(34,211,238,.06))] p-6 shadow-[0_26px_80px_rgba(0,0,0,.18)] sm:p-8">
        <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-emerald-300/70">● Brand Brain ready</p>
        <h1 className="mt-3 text-3xl font-semibold tracking-[-0.04em]">Brand Status</h1>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-white/40">
          Your brand intelligence workspace is ready for the next stage of content operations.
        </p>
      </section></div>
    </main>
  );
}
