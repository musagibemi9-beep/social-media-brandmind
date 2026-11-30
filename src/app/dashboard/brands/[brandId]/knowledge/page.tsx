import Link from "next/link";
import { notFound } from "next/navigation";
import {
  listBrandKnowledge,
  listBrandKnowledgeVersionsForBrand,
} from "@/lib/brand/brand-knowledge-service";
import {
  createKnowledgeAction,
  deleteKnowledgeAction,
  restoreKnowledgeVersionAction,
  reviewKnowledgeAction,
  updateKnowledgeAction,
} from "./actions";

export default async function BrandKnowledgePage({
  params,
  searchParams,
}: {
  params: Promise<{ brandId: string }>;
  searchParams: Promise<{ saved?: string; error?: string; review?: string; q?: string }>;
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
  const versionsByKnowledgeId = await listBrandKnowledgeVersionsForBrand(brandId).catch(() => new Map());

  const review = ["approved", "pending", "rejected"].includes(query.review ?? "") ? query.review : "all";
  const term = (typeof query.q === "string" ? query.q : "").trim().slice(0, 100).toLowerCase();
  const records = knowledge.filter(
    (item) =>
      (review === "all" || item.review_status === review) &&
      (!term ||
        [item.title, item.content, item.knowledge_type].some(
          (value) => typeof value === "string" && value.toLowerCase().includes(term),
        )),
  );

  return (
    <main className="bm-brand-detail-page min-h-[calc(100vh-4.25rem)] bg-[radial-gradient(circle_at_78%_0%,rgba(124,58,237,.12),transparent_30rem),radial-gradient(circle_at_8%_20%,rgba(34,211,238,.05),transparent_25rem)] px-4 py-6 text-white sm:px-6 lg:px-8 lg:py-8">
      <div className="mx-auto max-w-[1480px]">
        <header className="ar-directory-heading">
          <div>
            <h1>Knowledge</h1>
            <small>Approved records inform AI with full provenance and versioning.</small>
          </div>
          <div className="flex flex-wrap gap-2">
            <a
              href={`/api/brands/${encodeURIComponent(brandId)}/knowledge/export?format=json`}
              className="rounded-lg border border-white/20 px-3 py-1.5 text-xs font-semibold"
            >
              Export JSON
            </a>
            <a
              href={`/api/brands/${encodeURIComponent(brandId)}/knowledge/export?format=csv`}
              className="rounded-lg border border-white/20 px-3 py-1.5 text-xs font-semibold"
            >
              Export CSV
            </a>
          </div>
        </header>
        {query.saved === "1" && (
          <div className="mt-5 rounded-xl border border-emerald-300/15 bg-emerald-400/[0.07] p-4 text-sm text-emerald-200">
            Knowledge saved.
          </div>
        )}
        {query.error && (
          <div className="mt-5 rounded-xl border border-red-300/15 bg-red-400/[0.07] p-4 text-sm text-red-200">
            The knowledge change could not be completed.
          </div>
        )}

        <details className="ar-brand-quiet" open={query.error ? true : undefined}>
          <summary>Add knowledge</summary>
          <form action={createKnowledgeAction.bind(null, brandId)} className="mt-5 grid gap-4 lg:grid-cols-2">
            <label className="grid gap-2 text-sm font-medium">
              Title
              <input
                name="title"
                placeholder="e.g. About the organisation"
                className="rounded-xl border border-white/[0.09] bg-white/[0.035] px-3.5 py-3 text-sm text-white outline-none placeholder:text-white/20 transition focus:border-violet-300/40 focus:bg-white/[0.05]"
              />
            </label>
            <label className="grid gap-2 text-sm font-medium">
              Knowledge type
              <select name="knowledgeType" defaultValue="about" className="rounded-lg border px-3 py-2">
                <option>mission</option>
                <option>about</option>
                <option>audience</option>
                <option>product</option>
                <option>service</option>
                <option>voice</option>
                <option>guideline</option>
                <option>faq</option>
                <option>source</option>
                <option>other</option>
              </select>
            </label>
            <label className="grid gap-2 text-sm font-medium">
              Source type
              <select name="sourceType" defaultValue="manual" className="rounded-lg border px-3 py-2">
                <option value="manual">Manual</option>
                <option value="website">Website</option>
                <option value="document">Document</option>
                <option value="asset">Asset</option>
                <option value="research">Research</option>
              </select>
            </label>
            <label className="grid gap-2 text-sm font-medium">
              Review status
              <select name="reviewStatus" defaultValue="pending" className="rounded-lg border px-3 py-2">
                <option value="pending">Pending review</option>
                <option value="approved">Approved</option>
                <option value="rejected">Rejected</option>
              </select>
            </label>
            <label className="grid gap-2 text-sm font-medium lg:col-span-2">
              Source URL
              <input name="sourceUrl" type="url" placeholder="https://..." className="rounded-lg border px-3 py-2" />
            </label>
            <label className="grid gap-2 text-sm font-medium lg:col-span-2">
              Content
              <textarea
                name="content"
                required
                className="min-h-32 rounded-lg border px-3 py-2"
                placeholder="Enter the fact, rule, or guidance exactly as it should be understood."
              />
            </label>
            <div className="lg:col-span-2">
              <button type="submit" className="rounded-xl bg-white px-5 py-2.5 text-sm font-bold text-zinc-950 transition hover:bg-zinc-100">
                Add knowledge
              </button>
            </div>
          </form>
        </details>

        <section className="mt-6">
          <div className="flex items-end justify-between gap-4">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-white/30">Sources</p>
              <h2 className="mt-1 text-2xl font-semibold tracking-[-0.03em] text-white/90">Knowledge records</h2>
            </div>
            <p className="text-sm text-white/30">
              {records.length} of {knowledge.length} records
            </p>
          </div>
          <form method="get" className="mt-3 flex flex-wrap gap-2">
            <input name="q" aria-label="Search knowledge" placeholder="Search knowledge" defaultValue={term} className="rounded border px-3 py-2" />
            <select name="review" aria-label="Review status" defaultValue={review} className="rounded border px-3 py-2">
              <option value="all">All records</option>
              <option value="pending">Pending</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
            </select>
            <button className="rounded bg-[#0F52BA] px-3 py-2 text-sm text-white">Filter</button>
            <Link href={`/dashboard/brands/${brandId}/knowledge`}>Clear</Link>
          </form>
          <div className="ar-knowledge-grid mt-3">
            {records.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-white/10 bg-white/[0.02] p-6 text-sm text-white/30">
                No matching knowledge records.
              </div>
            ) : (
              records.map((item) => {
                const meta =
                  item.metadata && typeof item.metadata === "object" && !Array.isArray(item.metadata)
                    ? (item.metadata as Record<string, unknown>)
                    : {};
                const version =
                  typeof (item as { version_no?: number }).version_no === "number"
                    ? (item as { version_no: number }).version_no
                    : typeof meta.version === "number"
                      ? meta.version
                      : 1;
                const history = versionsByKnowledgeId.get(item.id) ?? [];
                return (
                  <article key={item.id} className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-6 shadow-[0_18px_50px_rgba(0,0,0,.12)]">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div>
                        <h3 className="text-lg font-semibold text-white/85">{item.title || "Untitled knowledge"}</h3>
                        <p className="mt-1 text-[10px] uppercase tracking-[0.16em] text-white/25">
                          v{version} · {item.knowledge_type} · {item.source_type} ·{" "}
                          {new Date(item.created_at).toLocaleDateString("en-GB", { timeZone: "Africa/Kampala" })}
                        </p>
                      </div>
                      <span
                        className={`rounded-full border px-3 py-1 text-[10px] font-bold uppercase tracking-wide ${
                          item.review_status === "approved"
                            ? "border-emerald-300/15 bg-emerald-300/[0.07] text-emerald-200"
                            : item.review_status === "rejected"
                              ? "border-red-300/15 bg-red-300/[0.07] text-red-200"
                              : "border-amber-300/15 bg-amber-300/[0.07] text-amber-200"
                        }`}
                      >
                        {item.review_status}
                      </span>
                    </div>
                    <details className="ar-brand-quiet">
                      <summary>Read record</summary>
                      <p className="whitespace-pre-wrap text-sm">{item.content}</p>
                    </details>
                    {item.source_url && <p className="mt-3 break-all text-xs text-white/25">Source: {item.source_url}</p>}
                    <details className="ar-brand-quiet mt-2">
                      <summary>Edit &amp; version</summary>
                      <form action={updateKnowledgeAction.bind(null, brandId, item.id)} className="mt-3 grid gap-2 text-xs">
                        <input name="title" defaultValue={item.title ?? ""} placeholder="Title" className="rounded border px-2 py-1.5" />
                        <input type="hidden" name="knowledgeType" value={item.knowledge_type} />
                        <input type="hidden" name="sourceType" value={item.source_type} />
                        <input name="sourceUrl" defaultValue={item.source_url ?? ""} placeholder="https://..." className="rounded border px-2 py-1.5" />
                        <select name="reviewStatus" defaultValue={item.review_status} className="rounded border px-2 py-1.5">
                          <option value="pending">Pending review</option>
                          <option value="approved">Approved</option>
                          <option value="rejected">Rejected</option>
                        </select>
                        <textarea name="content" required defaultValue={item.content} rows={3} className="rounded border px-2 py-1.5" />
                        <input name="changeReason" placeholder="Optional change reason" className="rounded border px-2 py-1.5" />
                        <button type="submit" className="min-h-9 rounded bg-[#0F52BA] px-3 py-1.5 text-xs font-semibold text-white">
                          Save new version
                        </button>
                      </form>
                      {history.length > 0 && (
                        <div className="mt-3 space-y-2 border-t border-white/10 pt-2 text-xs">
                          <p className="font-semibold text-white/70">Previous snapshots</p>
                          {history.slice(0, 5).map((ver: {
                            id: string;
                            version_no: number;
                            change_reason: string | null;
                            created_at: string;
                          }) => (
                            <div key={ver.id} className="flex flex-wrap items-center justify-between gap-2 rounded border border-white/10 px-2 py-1.5">
                              <span className="text-white/60">
                                v{ver.version_no} · {ver.change_reason || "Snapshot"}
                              </span>
                              <form action={restoreKnowledgeVersionAction.bind(null, brandId, item.id, ver.id)}>
                                <button type="submit" className="min-h-9 rounded border border-white/25 px-2.5 py-1 text-[11px] font-semibold text-white">
                                  Restore v{ver.version_no}
                                </button>
                              </form>
                            </div>
                          ))}
                        </div>
                      )}
                    </details>
                    <div className="mt-5 flex flex-wrap gap-2">
                      {item.review_status !== "approved" && (
                        <form action={reviewKnowledgeAction.bind(null, brandId, item.id, "approved")}>
                          <button className="min-h-9 rounded-lg border border-white/[0.09] bg-white/[0.03] px-3 py-2 text-xs font-semibold text-white/55 transition hover:bg-white/[0.08] hover:text-white">
                            Approve
                          </button>
                        </form>
                      )}
                      {item.review_status !== "pending" && (
                        <form action={reviewKnowledgeAction.bind(null, brandId, item.id, "pending")}>
                          <button className="min-h-9 rounded-lg border px-3 py-2 text-xs font-semibold">Mark pending</button>
                        </form>
                      )}
                      {item.review_status !== "rejected" && (
                        <form action={reviewKnowledgeAction.bind(null, brandId, item.id, "rejected")}>
                          <button className="min-h-9 rounded-lg border px-3 py-2 text-xs font-semibold">Reject</button>
                        </form>
                      )}
                      <form action={deleteKnowledgeAction.bind(null, brandId, item.id)}>
                        <button className="min-h-9 rounded-lg border border-red-400/30 px-3 py-2 text-xs font-semibold text-red-200">
                          Delete
                        </button>
                      </form>
                    </div>
                  </article>
                );
              })
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
