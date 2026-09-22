import { createClient } from "@/lib/supabase/server";
import Link from "next/link";
import { listMyWorkspacesAndBrands } from "@/lib/workspaces/workspace-service";

export default async function SocialAccountsPage() {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();

  if (!claims?.claims?.sub) {
    return <main className="p-8">Authentication required.</main>;
  }

  const workspaces = await listMyWorkspacesAndBrands();
  const brands = workspaces.flatMap((workspace) => workspace.brands);
  const brandIds = brands.map((brand) => brand.id);

  const { data: accounts } = brandIds.length
    ? await supabase
        .from("social_accounts")
        .select("id,brand_id,platform,account_name,username,status,token_expires_at")
        .in("brand_id", brandIds)
        .order("created_at", { ascending: false })
    : { data: [] };

  const byBrand = new Map(brands.map((brand) => [brand.id, brand]));

  return (
    <main className="px-4 py-6 text-zinc-900 sm:px-6 lg:px-8 lg:py-8">
      <div className="mx-auto max-w-7xl">
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-zinc-400">Channels</p>

        <div className="mt-2 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <h1 className="text-3xl font-bold">Social Accounts</h1>
            <p className="mt-1 max-w-2xl text-zinc-600">
              Manage connected destinations across your brands. The platform layer is extensible beyond the initial providers.
            </p>
          </div>

          <Link
            href="/dashboard/brands"
            className="rounded-lg border border-zinc-200 bg-white px-4 py-2 text-sm font-semibold shadow-sm transition hover:border-zinc-400 hover:shadow"
          >
            Manage brands
          </Link>
        </div>

        <section className="mt-6 rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm">
          <div className="flex items-end justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-zinc-400">Connected channels</p>
              <h2 className="mt-1 text-xl font-bold">Connected accounts</h2>
            </div>
            <span className="rounded-full bg-zinc-100 px-3 py-1 text-xs font-semibold text-zinc-600">
              {accounts?.length ?? 0} total
            </span>
          </div>

          <div className="mt-5 grid gap-3">
            {!accounts?.length ? (
              <p className="rounded-xl bg-zinc-50 p-6 text-sm text-zinc-500">
                No social accounts connected yet. Open a brand to connect Facebook, Instagram, or LinkedIn.
              </p>
            ) : (
              accounts.map((account: any) => (
                <div
                  key={account.id}
                  className="group flex flex-col justify-between gap-4 rounded-xl border border-zinc-200 p-4 transition hover:-translate-y-0.5 hover:border-zinc-400 hover:shadow-sm sm:flex-row sm:items-center"
                >
                  <div className="flex items-center gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-zinc-950 text-xs font-black text-white">
                      {account.platform === "instagram"
                        ? "◎"
                        : account.platform === "facebook"
                          ? "f"
                          : account.platform === "linkedin"
                            ? "in"
                            : "•"}
                    </span>

                    <div>
                      <p className="text-sm font-semibold">
                        {account.account_name || account.username || "Connected account"}
                      </p>
                      <p className="mt-1 text-xs capitalize text-zinc-500">
                        {byBrand.get(account.brand_id)?.name} · {account.platform} · {account.status}
                      </p>
                    </div>
                  </div>

                  <Link
                    href={"/dashboard/brands/" + account.brand_id + "/social-accounts"}
                    className="rounded-lg border border-zinc-200 px-3 py-2 text-xs font-semibold transition hover:border-zinc-400 hover:bg-zinc-50"
                  >
                    Manage
                  </Link>
                </div>
              ))
            )}
          </div>
        </section>

        <section className="mt-8">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-zinc-400">Brands</p>
          <h2 className="mt-1 text-xl font-bold">Brand destinations</h2>

          <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {brands.map((brand) => (
              <article
                key={brand.id}
                className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
              >
                <h3 className="font-bold">{brand.name}</h3>
                <p className="mt-1 text-sm text-zinc-500">
                  Connect and manage this brand&apos;s social destinations.
                </p>

                <Link
                  href={"/dashboard/brands/" + brand.id + "/social-accounts"}
                  className="mt-4 inline-block rounded-lg bg-zinc-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-zinc-800"
                >
                  Open connections
                </Link>
              </article>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
