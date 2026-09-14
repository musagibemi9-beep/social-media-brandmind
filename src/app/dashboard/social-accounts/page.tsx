import { createClient } from "@/lib/supabase/server";
import Link from "next/link";
import { listMyWorkspacesAndBrands } from "@/lib/workspaces/workspace-service";

export default async function SocialAccountsPage() {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub) return <main className="p-8">Authentication required.</main>;
  const workspaces = await listMyWorkspacesAndBrands();
  const brands = workspaces.flatMap(w => w.brands);
  const ids = brands.map(b => b.id);
  const { data: accounts } = ids.length ? await supabase.from("social_accounts").select("id,brand_id,platform,account_name,username,status,token_expires_at").in("brand_id", ids).order("created_at", { ascending: false }) : { data: [] };
  const byBrand = new Map(brands.map(b => [b.id, b]));
  return <main className="min-h-screen bg-zinc-50 px-4 py-6 text-zinc-900 sm:px-6 lg:px-8"><div className="mx-auto max-w-7xl"><Link href="/dashboard" className="text-sm text-zinc-500">← Overview</Link><div className="mt-2 flex flex-col justify-between gap-4 sm:flex-row sm:items-end"><div><h1 className="text-3xl font-bold">Social Accounts</h1><p className="mt-1 text-zinc-600">Manage connected destinations across your brands. The platform layer is extensible beyond the initial providers.</p></div><Link href="/dashboard/brands" className="rounded-lg border bg-white px-4 py-2 text-sm font-semibold">Manage brands</Link></div>
    <section className="mt-6 rounded-2xl border bg-white p-5 shadow-sm"><h2 className="font-semibold">Connected accounts</h2><div className="mt-4 grid gap-3">{!accounts?.length ? <p className="rounded-xl bg-zinc-50 p-6 text-sm text-zinc-500">No social accounts connected yet. Open a brand to connect Facebook, Instagram, or LinkedIn.</p> : accounts.map((a: any) => <div key={a.id} className="flex flex-col justify-between gap-3 rounded-xl border p-4 sm:flex-row sm:items-center"><div><p className="text-sm font-semibold">{a.account_name || a.username || "Connected account"}</p><p className="mt-1 text-xs capitalize text-zinc-500">{byBrand.get(a.brand_id)?.name} · {a.platform} · {a.status}</p></div><Link href={`/dashboard/brands/${a.brand_id}/social-accounts`} className="rounded-lg border px-3 py-2 text-xs font-semibold">Manage</Link></div>)}</div></section>
    <section className="mt-6"><h2 className="font-semibold">Brand destinations</h2><div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">{brands.map(b => <article key={b.id} className="rounded-2xl border bg-white p-5 shadow-sm"><h3 className="font-bold">{b.name}</h3><p className="mt-1 text-sm text-zinc-500">Connect and manage this brand's social destinations.</p><Link href={`/dashboard/brands/${b.id}/social-accounts`} className="mt-4 inline-block rounded-lg bg-zinc-900 px-4 py-2 text-sm font-semibold text-white">Open connections</Link></article>)}</div></section>
  </div></main>;
}
