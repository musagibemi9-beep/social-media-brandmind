import { createClient } from "@/lib/supabase/server";
import Link from "next/link";

export default async function CalendarPage() {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub) return <main className="p-8">Authentication required.</main>;
  const { data: items } = await supabase.from("content_items").select("id,title,caption,platform,status,scheduled_at,brands(name)").not("scheduled_at", "is", null).order("scheduled_at", { ascending: true });
  return <main className="min-h-screen bg-zinc-50 px-4 py-6 text-zinc-900 sm:px-6 lg:px-8"><div className="mx-auto max-w-7xl">
    <div className="flex flex-col justify-between gap-4 border-b pb-6 sm:flex-row sm:items-end"><div><Link href="/dashboard" className="text-sm text-zinc-500">← Overview</Link><h1 className="mt-2 text-3xl font-bold">Calendar</h1><p className="mt-1 text-zinc-600">Your scheduled content queue and publishing timeline.</p></div><Link href="/dashboard/content-studio" className="rounded-lg bg-zinc-900 px-4 py-2 text-sm font-semibold text-white">Create content</Link></div>
    <div className="mt-6 rounded-2xl border bg-white p-5 shadow-sm"><div className="grid gap-4">{!items?.length ? <div className="p-10 text-center text-zinc-500">Nothing scheduled yet. Save a draft, then schedule it from the content workflow.</div> : items.map((item: any) => <article key={item.id} className="rounded-xl border p-4"><div className="flex flex-col justify-between gap-3 sm:flex-row"><div><div className="flex flex-wrap gap-2 text-xs"><span className="rounded-full bg-zinc-100 px-2.5 py-1">{item.brands?.name ?? "Brand"}</span><span className="rounded-full bg-zinc-100 px-2.5 py-1 capitalize">{item.platform}</span><span className="rounded-full bg-zinc-100 px-2.5 py-1 capitalize">{item.status}</span></div><h2 className="mt-2 font-semibold">{item.title}</h2></div><time className="text-sm font-semibold">{new Date(item.scheduled_at).toLocaleString()}</time></div></article>)}</div></div>
  </div></main>;
}
