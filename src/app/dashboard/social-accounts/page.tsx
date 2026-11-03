import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getActiveWorkspace, listMyWorkspacesAndBrands } from "@/lib/workspaces/workspace-service";
import { resolveGlobalAccountsDestination } from "@/lib/social/brand-account-scope";

export default async function SocialAccountsPage({
  searchParams,
}: {
  searchParams: Promise<{ brandId?: string }>;
}) {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();

  if (!claims?.claims?.sub) {
    return <main className="p-8">Authentication required.</main>;
  }

  const workspaces = await listMyWorkspacesAndBrands();
  const activeWorkspace = await getActiveWorkspace(workspaces);
  const brands = activeWorkspace?.brands ?? [];
  const requestedBrandId = (await searchParams).brandId?.trim() || null;
  const brandIds = brands.map((brand) => brand.id);
  const destination = resolveGlobalAccountsDestination(brandIds, requestedBrandId);

  if (requestedBrandId && !destination) {
    notFound();
  }

  if (destination) {
    redirect(destination);
  }

  return (
    <main className="bm-accounts-page min-h-[calc(100vh-4.25rem)] bg-[radial-gradient(circle_at_78%_0%,rgba(124,58,237,.13),transparent_28rem),radial-gradient(circle_at_12%_22%,rgba(34,211,238,.06),transparent_24rem)] px-4 py-6 text-white sm:px-6 lg:px-8 lg:py-8">
      <div className="mx-auto max-w-[1120px]">
        <section className="relative overflow-hidden rounded-[30px] border border-white/[0.09] bg-[linear-gradient(135deg,rgba(124,58,237,.20),rgba(255,255,255,.035)_42%,rgba(34,211,238,.10))] p-6 shadow-[0_28px_90px_rgba(0,0,0,.24)] sm:p-8">
          <div className="absolute -right-24 -top-28 h-72 w-72 rounded-full bg-violet-400/15 blur-3xl" />
          <div className="absolute -bottom-40 left-1/3 h-80 w-80 rounded-full bg-cyan-300/10 blur-3xl" />
          <div className="relative">
            <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-white/10 bg-black/15 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.2em] text-white/55">
              <span className="h-1.5 w-1.5 rounded-full bg-cyan-300 shadow-[0_0_12px_rgba(103,232,249,.7)]" />
              Brand-scoped accounts
            </div>
            <h1 className="text-3xl font-semibold tracking-[-0.045em] sm:text-4xl">Choose a brand</h1>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-white/45">
              Social destinations belong to a specific brand. Choose the brand you want to manage so BrandMind never mixes accounts between brands.
            </p>
          </div>
        </section>

        {brands.length ? (
          <section className="mt-6 grid gap-4 sm:grid-cols-2">
            {brands.map((brand) => (
              <Link
                key={brand.id}
                href={`/dashboard/brands/${encodeURIComponent(brand.id)}/social-accounts`}
                className="group rounded-[24px] border border-white/[0.08] bg-white/[0.025] p-5 shadow-[0_18px_55px_rgba(0,0,0,.14)] transition hover:-translate-y-0.5 hover:border-violet-200/35 hover:bg-white/[0.045] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-300/80"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-white/30">Brand</p>
                    <h2 className="mt-2 truncate text-lg font-semibold text-white/90">{brand.name}</h2>
                    <p className="mt-2 text-sm leading-6 text-white/40">
                      View, connect and manage only this brand&apos;s social accounts.
                    </p>
                  </div>
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-white/45 transition group-hover:border-violet-200/30 group-hover:text-white">
                    →
                  </span>
                </div>
              </Link>
            ))}
          </section>
        ) : (
          <section className="mt-6 rounded-[24px] border border-dashed border-white/10 bg-white/[0.02] p-8 text-center">
            <h2 className="text-lg font-semibold text-white/85">No brands available</h2>
            <p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-white/40">
              Create or join a brand workspace before connecting social accounts.
            </p>
            <Link
              href="/dashboard/brands"
              className="mt-5 inline-flex rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-zinc-950"
            >
              Go to Brands →
            </Link>
          </section>
        )}
      </div>
    </main>
  );
}
