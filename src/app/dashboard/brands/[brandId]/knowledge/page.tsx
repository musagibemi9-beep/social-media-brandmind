import Link from "next/link";
import { notFound } from "next/navigation";
import { listBrandKnowledge } from "@/lib/brand/brand-knowledge-service";
import { createKnowledgeAction, reviewKnowledgeAction } from "./actions";

export default async function BrandKnowledgePage({
  params,
  searchParams,
}: {
  params: Promise<{ brandId: string }>;
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  const { brandId } = await params;
  const query = await searchParams;
  let knowledge;
  try {
    knowledge = await listBrandKnowledge(brandId);
  } catch (error) {
    if (error instanceof Error && error.message === "Brand not found.") notFound();
    throw error;
  }

  return (
    <main className="min-h-screen bg-zinc-50 px-6 py-10 text-zinc-900">
      <div className="mx-auto max-w-6xl">
        <Link href={`/dashboard/brands/${brandId}`} className="text-sm font-medium text-zinc-600">← Brand Brain</Link>
        <header className="mt-8">
          <p className="text-sm font-medium uppercase tracking-wide text-zinc-500">Brand Knowledge</p>
          <h1 className="mt-1 text-3xl font-semibold">Trusted knowledge base</h1>
          <p className="mt-2 max-w-3xl text-zinc-600">Add facts and guidance that BrandMind may use later. Only approved records are eligible for AI context.</p>
        </header>

        {query.saved === "1" && <div className="mt-6 rounded-lg border border-green-200 bg-green-50 p-4 text-sm text-green-800">Knowledge saved.</div>}
        {query.error && <div className="mt-6 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">The knowledge change could not be completed.</div>}

        <section className="mt-8 rounded-xl border bg-white p-6 shadow-sm">
          <h2 className="text-lg font-semibold">Add knowledge</h2>
          <form action={createKnowledgeAction.bind(null, brandId)} className="mt-5 grid gap-4 lg:grid-cols-2">
            <label className="grid gap-2 text-sm font-medium">Title<input name="title" placeholder="e.g. About the organisation" className="rounded-lg border px-3 py-2" /></label>
            <label className="grid gap-2 text-sm font-medium">Knowledge type<select name="knowledgeType" defaultValue="about" className="rounded-lg border px-3 py-2"><option>mission</option><option>about</option><option>audience</option><option>product</option><option>service</option><option>voice</option><option>guideline</option><option>faq</option><option>source</option><option>other</option></select></label>
            <label className="grid gap-2 text-sm font-medium">Source type<select name="sourceType" defaultValue="manual" className="rounded-lg border px-3 py-2"><option value="manual">Manual</option><option value="website">Website</option><option value="document">Document</option><option value="asset">Asset</option><option value="research">Research</option></select></label>
            <label className="grid gap-2 text-sm font-medium">Review status<select name="reviewStatus" defaultValue="pending" className="rounded-lg border px-3 py-2"><option value="pending">Pending review</option><option value="approved">Approved</option><option value="rejected">Rejected</option></select></label>
            <label className="grid gap-2 text-sm font-medium lg:col-span-2">Source URL<input name="sourceUrl" type="url" placeholder="https://..." className="rounded-lg border px-3 py-2" /></label>
            <label className="grid gap-2 text-sm font-medium lg:col-span-2">Content<textarea name="content" required className="min-h-32 rounded-lg border px-3 py-2" placeholder="Enter the fact, rule, or guidance exactly as it should be understood." /></label>
            <div className="lg:col-span-2"><button type="submit" className="rounded-lg bg-zinc-900 px-5 py-2.5 text-sm font-semibold text-white">Add knowledge</button></div>
          </form>
        </section>

        <section className="mt-8">
          <div className="flex items-end justify-between gap-4"><div><p className="text-sm font-medium text-zinc-500">Sources</p><h2 className="mt-1 text-2xl font-semibold">Knowledge records</h2></div><p className="text-sm text-zinc-500">{knowledge.length} record{knowledge.length === 1 ? "" : "s"}</p></div>
          <div className="mt-5 grid gap-4">
            {knowledge.length === 0 ? <div className="rounded-xl border bg-white p-6 text-sm text-zinc-600">No knowledge records yet.</div> : knowledge.map((item) => (
              <article key={item.id} className="rounded-xl border bg-white p-6 shadow-sm">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div><h3 className="text-lg font-semibold">{item.title || "Untitled knowledge"}</h3><p className="mt-1 text-xs uppercase tracking-wide text-zinc-500">{item.knowledge_type} · {item.source_type}</p></div>
                  <span className={`rounded-full px-3 py-1 text-xs font-semibold ${item.review_status === "approved" ? "bg-green-100 text-green-800" : item.review_status === "rejected" ? "bg-red-100 text-red-800" : "bg-amber-100 text-amber-800"}`}>{item.review_status}</span>
                </div>
                <p className="mt-4 whitespace-pre-wrap text-sm leading-6 text-zinc-700">{item.content}</p>
                {item.source_url && <p className="mt-3 break-all text-xs text-zinc-500">Source: {item.source_url}</p>}
                <div className="mt-5 flex flex-wrap gap-2">
                  {item.review_status !== "approved" && <form action={reviewKnowledgeAction.bind(null, brandId, item.id, "approved")}><button className="rounded-lg border px-3 py-2 text-xs font-semibold">Approve</button></form>}
                  {item.review_status !== "pending" && <form action={reviewKnowledgeAction.bind(null, brandId, item.id, "pending")}><button className="rounded-lg border px-3 py-2 text-xs font-semibold">Mark pending</button></form>}
                  {item.review_status !== "rejected" && <form action={reviewKnowledgeAction.bind(null, brandId, item.id, "rejected")}><button className="rounded-lg border px-3 py-2 text-xs font-semibold">Reject</button></form>}
                </div>
              </article>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
