import { createClient } from "@/lib/supabase/server";
import Link from "next/link";
import { listMyWorkspacesAndBrands, getActiveWorkspace } from "@/lib/workspaces/workspace-service";

const platformMark = (platform: string) =>
  platform === "instagram" ? "◎" : platform === "facebook" ? "f" : platform === "linkedin" ? "in" : "•";

export default async function SocialAccountsPage() {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();

  if (!claims?.claims?.sub) {
    return <main className="p-8">Authentication required.</main>;
  }

  const workspaces = await listMyWorkspacesAndBrands();
  const activeWorkspace = await getActiveWorkspace(workspaces);
  const brands = activeWorkspace?.brands ?? [];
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
    <main className="min-h-full bg-[#f7f7f8] px-4 py-6 text-zinc-950 sm:px-6 lg:px-8 lg:py-8">
      <div className="mx-auto max-w-[1400px]">
        <section className="relative overflow-hidden rounded-[28px] bg-zinc-950 p-6 text-white shadow-xl sm:p-8">
          <div className="absolute -right-20 -top-24 h-64 w-64 rounded-full bg-white/10 blur-3xl" />
          <div className="absolute -bottom-32 left-1/3 h-72 w-72 rounded-full bg-white/5 blur-3xl" />

          <div className="relative flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
            <div>
              <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-[11px] font-bold uppercase tracking-[0.18em] text-zinc-300">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                Channel Control
              </div>
              <h1 className="text-3xl font-black tracking-tight sm:text-4xl">Social Accounts</h1>
              <p className="mt-3 max-w-2xl text-sm leading-6 text-zinc-400">
                One control layer for every connected destination across your brands.
              </p>
            </div>

            <Link
              href="/dashboard/brands"
              className="inline-flex items-center justify-center rounded-xl bg-white px-5 py-3 text-sm font-bold text-zinc-950 shadow-lg transition hover:-translate-y-0.5 hover:bg-zinc-100"
            >
              Manage brands <span className="ml-2">→</span>
            </Link>
          </div>
        </section>

        <section className="mt-6 overflow-hidden rounded-[24px] border border-zinc-200 bg-white shadow-sm">
          <div className="flex flex-col justify-between gap-4 border-b border-zinc-100 px-5 py-5 sm:flex-row sm:items-center sm:px-6">
            <div>
              <p className="text-[11px] font-black uppercase tracking-[0.18em] text-zinc-400">Live connections</p>
              <h2 className="mt-1 text-xl font-black tracking-tight">Connected channels</h2>
            </div>
            <span className="rounded-full bg-zinc-950 px-3 py-1.5 text-xs font-bold text-white">
              {accounts?.length ?? 0} connected
            </span>
          </div>

          <div className="divide-y divide-zinc-100">
            {!accounts?.length ? (
              <div className="p-8">
                <div className="rounded-2xl border border-dashed border-zinc-300 bg-zinc-50 p-8 text-center">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-zinc-950 text-lg text-white">+</div>
                  <p className="mt-4 font-bold">No channels connected</p>
                  <p className="mx-auto mt-1 max-w-md text-sm text-zinc-500">
                    Open a brand to connect Facebook, Instagram, or LinkedIn.
                  </p>
                </div>
              </div>
            ) : (
              accounts.map((account: any) => (
                <div
                  key={account.id}
                  className="group flex flex-col justify-between gap-5 px-5 py-5 transition hover:bg-zinc-50 sm:flex-row sm:items-center sm:px-6"
                >
                  <div className="flex min-w-0 items-center gap-4">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-zinc-950 text-sm font-black text-white shadow-sm">
                      {platformMark(account.platform)}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate font-bold">
                        {account.account_name || account.username || "Connected account"}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-zinc-500">
                        <span>{byBrand.get(account.brand_id)?.name}</span>
                        <span>·</span>
                        <span className="capitalize">{account.platform}</span>
                        <span>·</span>
                        <span className="inline-flex items-center gap-1 font-semibold text-emerald-600">
                          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                          {account.status}
                        </span>
                      </div>
                    </div>
                  </div>

                  <Link
                    href={"/dashboard/brands/" + account.brand_id + "/social-accounts"}
                    className="inline-flex items-center justify-center rounded-xl border border-zinc-200 px-4 py-2.5 text-xs font-bold transition group-hover:border-zinc-900 group-hover:bg-zinc-950 group-hover:text-white"
                  >
                    Manage <span className="ml-2">→</span>
                  </Link>
                </div>
              ))
            )}
          </div>
        </section>

        <section className="mt-8">
          <div className="flex items-end justify-between gap-4">
            <div>
              <p className="text-[11px] font-black uppercase tracking-[0.18em] text-zinc-400">Workspace structure</p>
              <h2 className="mt-1 text-xl font-black tracking-tight">Brand destinations</h2>
            </div>
            <span className="hidden text-xs font-semibold text-zinc-400 sm:block">{brands.length} brands</span>
          </div>

          <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {brands.map((brand) => (
              <article
                key={brand.id}
                className="group relative overflow-hidden rounded-[22px] border border-zinc-200 bg-white p-5 shadow-sm transition hover:-translate-y-1 hover:border-zinc-300 hover:shadow-xl"
              >
                <div className="absolute right-0 top-0 h-24 w-24 rounded-full bg-zinc-100 blur-2xl transition group-hover:bg-zinc-200" />
                <div className="relative">
                  <div className="flex items-start justify-between">
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-zinc-950 text-sm font-black text-white">
                      {brand.name.slice(0, 1).toUpperCase()}
                    </div>
                    <span className="rounded-full bg-zinc-100 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                      Brand
                    </span>
                  </div>

                  <h3 className="mt-5 text-lg font-black">{brand.name}</h3>
                  <p className="mt-1 text-sm leading-5 text-zinc-500">
                    Connect and manage this brand&apos;s social destinations.
                  </p>

                  <Link
                    href={"/dashboard/brands/" + brand.id + "/social-accounts"}
                    className="mt-5 inline-flex w-full items-center justify-between rounded-xl bg-zinc-950 px-4 py-3 text-sm font-bold text-white transition hover:bg-zinc-800"
                  >
                    Open connections <span>↗</span>
                  </Link>
                </div>
              </article>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
