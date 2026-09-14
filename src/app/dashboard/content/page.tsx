import { createClient } from "@/lib/supabase/server";
import Link from "next/link";

export default async function ContentLibraryPage() {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub) return <main className="p-8">Authentication required.</main>;
  const { data: items } = await supabase.from("content_items").select("id,title,caption,platform,format,status,scheduled_at,updated_at,brands(name)").order("updated_at", { ascending: false });
  return <main className="min-h-screen bg-zinc-50 px-4 py-6 text-zinc-900 sm:px-6 lg:px-8"><div className="mx-auto max-w-7xl">
    <div className="flex flex-col justify-between gap-4 border-b pb-6 sm:flex-row sm:items-end"><div><Link href="/dashboard" className="text-sm text-zinc-500">← Overview</Link><h1 className="mt-2 text-3xl font-bold">Content Library</h1><p className="mt-1 text-zinc-600">Every draft, approved item, scheduled post, and published record in one place.</p></div><Link href="/dashboard/content-studio" className="rounded-lg bg-zinc-900 px-4 py-2 text-sm font-semibold text-white">Create content</Link></div>
    <div className="mt-6 grid gap-4">{!items?.length ? <div className="rounded-2xl border bg-white p-10 text-center text-zinc-500">No content yet. Create your first brand-grounded draft.</div> : items.map((item: any) => <article key={item.id} className="rounded-2xl border bg-white p-5 shadow-sm"><div className="flex flex-col justify-between gap-3 sm:flex-row"><div><div className="flex flex-wrap gap-2 text-xs"><span className="rounded-full bg-zinc-100 px-2.5 py-1 font-medium">{item.brands?.name ?? "Brand"}</span><span className="rounded-full bg-zinc-100 px-2.5 py-1 font-medium capitalize">{item.platform}</span><span className="rounded-full bg-zinc-100 px-2.5 py-1 font-medium capitalize">{item.status}</span></div><h2 className="mt-3 text-lg font-semibold">{item.title}</h2><p className="mt-2 line-clamp-3 whitespace-pre-wrap text-sm leading-6 text-zinc-600">{item.caption}</p></div><div className="shrink-0 text-right text-xs text-zinc-500">{new Date(item.updated_at).toLocaleDateString()}</div></div></article>)}</div>
  </div></main>;
}
