import Link from "next/link";
import { approveFindingAction, reviewFindingAction, scanWebsiteAction } from "./actions";
import { getLatestBrandDiscovery, listBrandDiscoveryFindings } from "@/lib/brand/brand-discovery-service";
import { getBrandBrainOverview } from "@/lib/brand/brand-brain-service";

export default async function WebsiteIntelligencePage({ params, searchParams }: { params: Promise<{ brandId: string }>; searchParams: Promise<{ scanned?: string; saved?: string; error?: string }> }) {
  const { brandId } = await params;
  const query = await searchParams;
  const overview = await getBrandBrainOverview(brandId);
  const latest = await getLatestBrandDiscovery(brandId);
  const findings = latest ? await listBrandDiscoveryFindings(brandId, latest.id) : [];
  const websiteUrl = overview.brand.website_url ?? "";

  const grouped = {
    page: findings.filter((item) => item.findingType === "page"),
    related_name: findings.filter((item) => item.findingType === "related_name"),
    social_profile: findings.filter((item) => item.findingType === "social_profile"),
  };

  return (
    <main className="min-h-screen bg-zinc-50 px-6 py-10 text-zinc-900">
      <div className="mx-auto max-w-6xl">
        <Link href={`/dashboard/brands/${brandId}`} className="text-sm font-medium text-zinc-600">← Brand Brain</Link>
        <header className="mt-8">
          <p className="text-sm font-medium uppercase tracking-wide text-zinc-500">Brand Intelligence</p>
          <h1 className="mt-1 text-3xl font-semibold">Website & public presence</h1>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-zinc-600">Scan the public website, discover relevant pages, brand-related names, and public social profiles. Nothing becomes trusted Brand Knowledge until you approve it.</p>
        </header>

        {query.scanned && <Banner text="Scan completed. Review the discoveries below." />}
        {query.saved && <Banner text="Discovery updated." />}
        {query.error && <Banner text="The requested operation could not be completed. Check the website URL and try again." error />}

        <section className="mt-8 rounded-xl border bg-white p-6 shadow-sm">
          <form action={scanWebsiteAction.bind(null, brandId)} className="grid gap-4 md:grid-cols-[1fr_220px_auto] md:items-end">
            <label className="block">
              <span className="text-sm font-semibold">Website URL</span>
              <input name="websiteUrl" defaultValue={websiteUrl} readOnly={Boolean(websiteUrl)} placeholder="https://example.org" className="mt-2 w-full rounded-lg border px-3 py-2.5 text-sm outline-none" />
              {!websiteUrl && <span className="mt-1 block text-xs text-zinc-500">Add a website on Brand Profile first.</span>}
            </label>
            <label className="block">
              <span className="text-sm font-semibold">Scan depth</span>
              <select name="mode" defaultValue="controlled" className="mt-2 w-full rounded-lg border px-3 py-2.5 text-sm">
                <option value="controlled">Controlled Deep · 20 pages</option>
                <option value="full">Full Website · 100 pages</option>
              </select>
            </label>
            <button type="submit" disabled={!websiteUrl} className="rounded-lg bg-zinc-900 px-5 py-2.5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40">Scan Website</button>
          </form>
        </section>

        <section className="mt-6 grid gap-4 md:grid-cols-4">
          <Stat label="Run status" value={latest?.status ?? "Not scanned"} />
          <Stat label="Pages scanned" value={String(latest?.pagesScanned ?? 0)} />
          <Stat label="Discoveries" value={String(latest?.findingsCount ?? 0)} />
          <Stat label="Mode" value={latest?.crawlMode === "full" ? "Full" : latest ? "Controlled" : "—"} />
        </section>

        {latest?.errorSummary && <p className="mt-4 text-sm text-amber-700">{latest.errorSummary}</p>}

        <div className="mt-8 grid gap-6 lg:grid-cols-3">
          <FindingGroup title="Website pages" items={grouped.page} brandId={brandId} />
          <FindingGroup title="Related names" items={grouped.related_name} brandId={brandId} />
          <FindingGroup title="Social profiles" items={grouped.social_profile} brandId={brandId} />
        </div>

        {!latest && <section className="mt-8 rounded-xl border border-dashed bg-white p-10 text-center"><p className="font-semibold">No discovery run yet</p><p className="mt-2 text-sm text-zinc-500">Start a scan to populate BrandMind intelligence.</p></section>}
      </div>
    </main>
  );
}

function FindingGroup({ title, items, brandId }: { title: string; items: Awaited<ReturnType<typeof listBrandDiscoveryFindings>>; brandId: string }) {
  return (
    <section className="min-w-0 rounded-xl border bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">{title}</h2>
        <span className="shrink-0 text-sm font-normal text-zinc-400">{items.length}</span>
      </div>
      <div className="mt-4 grid gap-3">
        {items.length === 0 ? <p className="text-sm text-zinc-500">Nothing discovered yet.</p> : items.map((item) => <FindingCard key={item.id} item={item} brandId={brandId} />)}
      </div>
    </section>
  );
}

function FindingCard({ item, brandId }: { item: Awaited<ReturnType<typeof listBrandDiscoveryFindings>>[number]; brandId: string }) {
  const metadata = item.metadata;
  const previewUrl = typeof metadata.previewUrl === "string" ? metadata.previewUrl : null;
  const platform = typeof metadata.platform === "string" ? metadata.platform : item.title?.replace(/ profile$/i, "") ?? "Social";
  const isSocial = item.findingType === "social_profile";

  return (
    <article className="overflow-hidden rounded-lg border bg-white">
      {isSocial ? (
        <div className="flex items-center gap-3 border-b bg-zinc-50 px-4 py-3">
          <SocialIcon platform={platform} />
          <div className="min-w-0 flex-1">
            <h3 className="truncate text-sm font-semibold">{platform}</h3>
            <p className="text-xs text-zinc-500">Public social profile</p>
          </div>
          <span className="shrink-0 rounded-full bg-white px-2 py-1 text-[11px] capitalize text-zinc-600 shadow-sm">{item.reviewStatus}</span>
        </div>
      ) : (
        <div className="relative aspect-[16/7] w-full overflow-hidden bg-zinc-100">
          {previewUrl ? <img src={previewUrl} alt="" className="h-full w-full object-cover" /> : <div className="flex h-full items-center justify-center text-xs font-semibold uppercase tracking-wide text-zinc-400">Website page</div>}
          <span className="absolute right-3 top-3 rounded-full bg-white/95 px-2 py-1 text-[11px] capitalize text-zinc-600 shadow-sm">{item.reviewStatus}</span>
        </div>
      )}
      <div className="p-4">
        {!isSocial && <h3 className="text-sm font-semibold leading-5">{item.title ?? "Discovery"}</h3>}
        <p className="mt-2 break-words text-sm leading-5 text-zinc-700">{item.content.slice(0, isSocial ? 300 : 700)}{item.content.length > (isSocial ? 300 : 700) ? "…" : ""}</p>
        <a href={item.sourceUrl} target="_blank" rel="noreferrer" className="mt-2 block truncate text-xs text-zinc-500">Source: {item.sourceUrl}</a>
        <div className="mt-3 flex flex-wrap gap-2">
          {item.reviewStatus !== "approved" && <form action={reviewFindingAction.bind(null, brandId, item.id, "approved")}><button className="rounded-md border px-2.5 py-1.5 text-xs font-semibold">Approve</button></form>}
          {item.reviewStatus !== "pending" && <form action={reviewFindingAction.bind(null, brandId, item.id, "pending")}><button className="rounded-md border px-2.5 py-1.5 text-xs">Pending</button></form>}
          {item.reviewStatus !== "rejected" && <form action={reviewFindingAction.bind(null, brandId, item.id, "rejected")}><button className="rounded-md border px-2.5 py-1.5 text-xs">Reject</button></form>}
          {item.reviewStatus !== "approved" && <form action={approveFindingAction.bind(null, brandId, item.id)}><button className="rounded-md bg-zinc-900 px-2.5 py-1.5 text-xs font-semibold text-white">Add to Brand Brain</button></form>}
        </div>
      </div>
    </article>
  );
}

function SocialIcon({ platform }: { platform: string }) {
  const key = platform.toLowerCase();
  const label = key === "facebook" ? "f" : key === "instagram" ? "◎" : key === "linkedin" ? "in" : key === "youtube" ? "▶" : key === "tiktok" ? "♪" : key === "threads" ? "@" : key === "x" ? "X" : key === "bluesky" ? "✦" : "↗";
  return <span aria-hidden="true" className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border bg-white text-sm font-bold text-zinc-800 shadow-sm">{label}</span>;
}

function Stat({ label, value }: { label: string; value: string }) { return <div className="rounded-xl border bg-white p-4 shadow-sm"><p className="text-xs font-semibold uppercase tracking-wide text-zinc-500">{label}</p><p className="mt-2 text-xl font-bold capitalize">{value}</p></div>; }
function Banner({ text, error = false }: { text: string; error?: boolean }) { return <div className={`mt-6 rounded-lg border px-4 py-3 text-sm ${error ? "border-red-200 bg-red-50 text-red-700" : "border-zinc-200 bg-white text-zinc-700"}`}>{text}</div>; }
