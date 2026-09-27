import { createClient } from "@/lib/supabase/server";
import Link from "next/link";
import { listMyWorkspacesAndBrands, getActiveWorkspace } from "@/lib/workspaces/workspace-service";

const platformMark = (platform: string) =>
  platform === "instagram" ? "◎" : platform === "facebook" ? "f" : platform === "linkedin" ? "in" : "•";

const platformLabel = (platform: string) =>
  platform.charAt(0).toUpperCase() + platform.slice(1);

const platformTone = (platform: string) => {
  if (platform === "instagram") return "from-fuchsia-300/20 via-pink-300/10 to-orange-300/10 border-fuchsia-200/15";
  if (platform === "facebook") return "from-blue-300/20 to-cyan-300/10 border-blue-200/15";
  if (platform === "linkedin") return "from-sky-300/20 to-blue-300/10 border-sky-200/15";
  return "from-white/10 to-white/[0.03] border-white/10";
};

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
    <main className="min-h-[calc(100vh-4.25rem)] bg-[radial-gradient(circle_at_78%_0%,rgba(124,58,237,.13),transparent_28rem),radial-gradient(circle_at_12%_22%,rgba(34,211,238,.06),transparent_24rem)] px-4 py-6 text-white sm:px-6 lg:px-8 lg:py-8">
      <div className="mx-auto max-w-[1480px]">
        <section className="relative overflow-hidden rounded-[30px] border border-white/[0.09] bg-[linear-gradient(135deg,rgba(124,58,237,.20),rgba(255,255,255,.035)_42%,rgba(34,211,238,.10))] p-6 shadow-[0_28px_90px_rgba(0,0,0,.24)] sm:p-8">
          <div className="absolute -right-24 -top-28 h-72 w-72 rounded-full bg-violet-400/15 blur-3xl" />
          <div className="absolute -bottom-40 left-1/3 h-80 w-80 rounded-full bg-cyan-300/10 blur-3xl" />

          <div className="relative flex flex-col justify-between gap-7 lg:flex-row lg:items-end">
            <div>
              <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-white/10 bg-black/15 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.2em] text-white/55">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-300 shadow-[0_0_12px_rgba(110,231,183,.8)]" />
                Channel control
              </div>
              <h1 className="text-3xl font-semibold tracking-[-0.045em] sm:text-4xl">Social Accounts</h1>
              <p className="mt-3 max-w-2xl text-sm leading-6 text-white/45">
                Connect and control the destinations BrandMind can publish to.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              {["Facebook", "Instagram", "LinkedIn"].map((platform) => (
                <span key={platform} className="rounded-xl border border-white/10 bg-white/[0.045] px-3 py-2 text-xs font-semibold text-white/60">
                  {platform}
                </span>
              ))}
            </div>
          </div>
        </section>

        <section className="mt-6 overflow-hidden rounded-[26px] border border-white/[0.08] bg-white/[0.025] shadow-[0_22px_70px_rgba(0,0,0,.16)]">
          <div className="flex flex-col justify-between gap-4 border-b border-white/[0.07] px-5 py-5 sm:flex-row sm:items-center sm:px-6">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/30">Live connections</p>
              <h2 className="mt-1 text-xl font-semibold tracking-[-0.025em]">Connected channels</h2>
            </div>
            <span className="rounded-full border border-white/10 bg-white/[0.06] px-3 py-1.5 text-xs font-bold text-white/65">
              {accounts?.length ?? 0} connected
            </span>
          </div>

          <div className="divide-y divide-white/[0.06]">
            {!accounts?.length ? (
              <div className="p-6 sm:p-8">
                <div className="relative overflow-hidden rounded-[22px] border border-dashed border-white/10 bg-[linear-gradient(135deg,rgba(124,58,237,.07),rgba(255,255,255,.02))] p-9 text-center">
                  <div className="absolute -right-12 -top-12 h-32 w-32 rounded-full bg-violet-400/10 blur-3xl" />
                  <div className="relative mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.06] text-xl text-white shadow-[0_0_30px_rgba(124,58,237,.12)]">+</div>
                  <p className="relative mt-4 font-semibold">No channels connected</p>
                  <p className="relative mx-auto mt-1 max-w-md text-sm leading-6 text-white/35">
                    Open a brand to connect Facebook, Instagram, or LinkedIn. Once connected, those destinations become available in Create.
                  </p>
                  {brands[0] && (
                    <Link
                      href={"/dashboard/brands/" + brands[0].id + "/social-accounts"}
                      className="relative mt-5 inline-flex rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-zinc-950 transition hover:-translate-y-0.5 hover:bg-zinc-100"
                    >
                      Connect a channel
                    </Link>
                  )}
                </div>
              </div>
            ) : (
              accounts.map((account: any) => (
                <div key={account.id} className="group flex flex-col justify-between gap-5 px-5 py-5 transition hover:bg-white/[0.025] sm:flex-row sm:items-center sm:px-6">
                  <div className="flex min-w-0 items-center gap-4">
                    <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border bg-gradient-to-br text-sm font-black text-white shadow-[0_10px_30px_rgba(0,0,0,.16)] ${platformTone(account.platform)}`}>
                      {platformMark(account.platform)}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-white/90">
                        {account.account_name || account.username || "Connected account"}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-white/35">
                        <span>{byBrand.get(account.brand_id)?.name}</span>
                        <span>·</span>
                        <span>{platformLabel(account.platform)}</span>
                        <span>·</span>
                        <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-200/75">
                          <span className="h-1.5 w-1.5 rounded-full bg-emerald-300 shadow-[0_0_8px_rgba(110,231,183,.7)]" />
                          {account.status}
                        </span>
                      </div>
                    </div>
                  </div>

                  <Link
                    href={"/dashboard/brands/" + account.brand_id + "/social-accounts"}
                    className="inline-flex items-center justify-center rounded-xl border border-white/[0.09] bg-white/[0.025] px-4 py-2.5 text-xs font-semibold text-white/60 transition hover:border-white/[0.16] hover:bg-white/[0.07] hover:text-white"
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
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/30">Workspace structure</p>
              <h2 className="mt-1 text-xl font-semibold tracking-[-0.025em]">Brand destinations</h2>
            </div>
            <span className="hidden text-xs font-semibold text-white/25 sm:block">{brands.length} brands</span>
          </div>

          <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {brands.map((brand) => (
              <article key={brand.id} className="group relative overflow-hidden rounded-[24px] border border-white/[0.08] bg-white/[0.025] p-5 transition hover:-translate-y-1 hover:border-white/[0.14] hover:bg-white/[0.04] hover:shadow-[0_22px_60px_rgba(0,0,0,.18)]">
                <div className="absolute -right-8 -top-8 h-28 w-28 rounded-full bg-violet-400/10 blur-3xl transition group-hover:bg-violet-400/20" />
                <div className="absolute -bottom-10 -left-8 h-24 w-24 rounded-full bg-cyan-300/5 blur-3xl" />
                <div className="relative">
                  <div className="flex items-start justify-between">
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/10 bg-gradient-to-br from-violet-300/20 to-cyan-300/10 text-sm font-black text-white">
                      {brand.name.slice(0, 1).toUpperCase()}
                    </div>
                    <span className="rounded-full border border-white/10 bg-white/[0.045] px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-white/35">
                      Brand
                    </span>
                  </div>

                  <h3 className="mt-5 text-lg font-semibold text-white/90">{brand.name}</h3>
                  <p className="mt-1 text-sm leading-5 text-white/35">
                    Connect and manage this brand&apos;s social destinations.
                  </p>

                  <Link
                    href={"/dashboard/brands/" + brand.id + "/social-accounts"}
                    className="mt-5 inline-flex w-full items-center justify-between rounded-xl border border-white/[0.09] bg-white/[0.045] px-4 py-3 text-sm font-semibold text-white/70 transition hover:border-white/[0.16] hover:bg-white/[0.08] hover:text-white"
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
