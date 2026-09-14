import { createClient } from "@/lib/supabase/server";
import Link from "next/link";

export default async function AnalyticsPage() {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub) return <main className="p-8">Authentication required.</main>;
  const { data: items } = await supabase.from("content_items").select("status,platform,created_at,published_at");
  const all = items ?? [];
  const count = (status: string) => all.filter(i => i.status === status).length;
  const platforms = [...new Set(all.map(i => i.platform))];
  return <main className="min-h-screen bg-zinc-50 px-4 py-6 text-zinc-900 sm:px-6 lg:px-8"><div className="mx-auto max-w-7xl">
    <Link href="/dashboard" className="text-sm text-zinc-500">← Overview</Link><h1 className="mt-2 text-3xl font-bold">Analytics</h1><p className="mt-1 text-zinc-600">Content and publishing intelligence. Provider-level performance will populate as connected networks expose analytics.</p>
    <section className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4"><Card label="Total content" value={String(all.length)} /><Card label="Drafts" value={String(count("draft"))} /><Card label="Scheduled" value={String(count("scheduled"))} /><Card label="Published" value={String(count("published"))} /></section>
    <section className="mt-6 grid gap-6 lg:grid-cols-2"><div className="rounded-2xl border bg-white p-6 shadow-sm"><h2 className="font-semibold">Platforms in use</h2><div className="mt-4 flex flex-wrap gap-2">{platforms.length ? platforms.map(p => <span key={p} className="rounded-full bg-zinc-100 px-3 py-1.5 text-sm capitalize">{p}</span>) : <p className="text-sm text-zinc-500">No content yet.</p>}</div></div><div className="rounded-2xl border bg-white p-6 shadow-sm"><h2 className="font-semibold">Learning layer</h2><p className="mt-3 text-sm leading-6 text-zinc-600">BrandMind is structured to learn from published performance and improve future content. Connect social accounts and publish content to begin collecting provider analytics.</p><Link href="/dashboard/brands" className="mt-5 inline-block rounded-lg border px-4 py-2 text-sm font-semibold">Manage connections</Link></div></section>
  </div></main>;
}
function Card({ label, value }: { label: string; value: string }) { return <div className="rounded-2xl border bg-white p-5 shadow-sm"><p className="text-sm text-zinc-500">{label}</p><p className="mt-2 text-2xl font-bold">{value}</p></div>; }
