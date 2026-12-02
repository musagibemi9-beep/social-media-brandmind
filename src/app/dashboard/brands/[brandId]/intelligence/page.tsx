import Link from "next/link";
import SafeImage from "@/components/safe-image";
import SocialPlatformIcon from "@/components/social-platform-icon";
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
    <main className="bm-brand-detail-page bm-website-intelligence min-h-[calc(100vh-4.25rem)] bg-[radial-gradient(circle_at_78%_0%,rgba(124,58,237,.12),transparent_30rem),radial-gradient(circle_at_8%_20%,rgba(34,211,238,.05),transparent_25rem)] px-4 py-6 text-white sm:px-6 lg:px-8 lg:py-8">
      <div className="mx-auto max-w-[1480px]">
        <Link href={`/dashboard/brands/${brandId}`} className="text-xs font-semibold text-white/35 transition hover:text-white/70">← Brand Brain</Link>
        <header className="bm-brand-detail-hero mt-6 rounded-[28px] border border-white/[0.08] bg-[linear-gradient(135deg,rgba(124,58,237,.15),rgba(255,255,255,.025)_50%,rgba(34,211,238,.06))] p-6 shadow-[0_26px_80px_rgba(0,0,0,.18)] sm:p-8">
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-violet-200/35">Brand Intelligence</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-[-0.045em] sm:text-4xl">Website & public presence</h1>
          <p className="mt-3 max-w-3xl text-sm leading-6 text-white/40">Scan the public website, discover relevant pages, brand-related names, and public social profiles. Nothing becomes trusted Brand Knowledge until you approve it.</p>
        </header>

        {query.scanned && <Banner text="Scan completed. Review the discoveries below." />}
        {query.saved && <Banner text="Discovery updated." />}
        {query.error && <Banner text="The requested operation could not be completed. Check the website URL and try again." error />}

        <section className="mt-6 rounded-[24px] border border-white/[0.08] bg-white/[0.025] p-6 shadow-[0_20px_60px_rgba(0,0,0,.13)]">
          <form action={scanWebsiteAction.bind(null, brandId)} className="grid gap-4 md:grid-cols-[1fr_220px_auto] md:items-end">
            <label className="block">
              <span className="text-xs font-semibold text-white/60">Website URL</span>
              <input name="websiteUrl" defaultValue={websiteUrl} readOnly={Boolean(websiteUrl)} placeholder="https://example.org" className="mt-2 w-full rounded-xl border border-white/[0.09] bg-white/[0.035] px-3.5 py-3 text-sm text-white outline-none placeholder:text-white/20 transition focus:border-violet-300/40 focus:bg-white/[0.05]" />
              {!websiteUrl && <span className="mt-1 block text-xs text-white/30">Add a website on Brand Profile first.</span>}
            </label>
            <label className="block">
              <span className="text-sm font-semibold">Scan depth</span>
              <select name="mode" defaultValue="controlled" className="mt-2 w-full rounded-xl border border-white/[0.09] bg-white/[0.035] px-3.5 py-3 text-sm text-white outline-none transition focus:border-violet-300/40">
                <option value="controlled">Controlled Deep · 20 pages</option>
                <option value="full">Full Website · 100 pages</option>
              </select>
            </label>
            <button type="submit" disabled={!websiteUrl} className="rounded-xl bg-white px-5 py-2.5 text-sm font-bold text-zinc-950 transition hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-40">Scan Website</button>
          </form>
        </section>

        <section className="mt-5 grid gap-4 md:grid-cols-4">
          <Stat label="Run status" value={latest?.status ?? "Not scanned"} />
          <Stat label="Pages scanned" value={String(latest?.pagesScanned ?? 0)} />
          <Stat label="Discoveries" value={String(latest?.findingsCount ?? 0)} />
          <Stat label="Mode" value={latest?.crawlMode === "full" ? "Full" : latest ? "Controlled" : "—"} />
        </section>

        {latest?.errorSummary && <p className="mt-4 text-sm text-amber-700">Some pages could not be scanned.</p>}

        <div className="mt-6 grid gap-5 lg:grid-cols-3">
          <FindingGroup title="Website pages" items={grouped.page} brandId={brandId} />
          <FindingGroup title="Related names" items={grouped.related_name} brandId={brandId} />
          <FindingGroup title="Social profiles" items={grouped.social_profile} brandId={brandId} />
        </div>

        {!latest && <section className="mt-6 rounded-[24px] border border-dashed border-white/10 bg-white/[0.02] p-10 text-center"><p className="font-semibold">No discovery run yet</p><p className="mt-2 text-sm text-zinc-500">Start a scan to populate ARSTARCOM intelligence.</p></section>}
      </div>
    </main>
  );
}

function FindingGroup({ title, items, brandId }: { title: string; items: Awaited<ReturnType<typeof listBrandDiscoveryFindings>>; brandId: string }) {
  return (
    <section className="min-w-0 rounded-[24px] border border-white/[0.08] bg-white/[0.025] p-5 shadow-[0_20px_60px_rgba(0,0,0,.13)]">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold text-white/90">{title}</h2>
        <span className="shrink-0 rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[10px] font-bold text-white/30">{items.length}</span>
      </div>
      <div className="mt-4 grid gap-3">
        {items.length === 0 ? <p className="text-sm text-white/30">Nothing discovered yet.</p> : items.map((item) => <FindingCard key={item.id} item={item} brandId={brandId} />)}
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
    <article className="overflow-hidden rounded-2xl border border-white/[0.08] bg-white/[0.025]">
      {isSocial ? (
        <div className="flex items-center gap-3 border-b border-white/[0.07] bg-white/[0.02] px-4 py-3">
          <SocialIcon platform={platform} />
          <div className="min-w-0 flex-1">
            <h3 className="truncate text-sm font-semibold text-white/80">{platform}</h3>
            <p className="text-xs text-white/30">Public social profile</p>
          </div>
          <span className="shrink-0 rounded-full border border-white/10 bg-white/[0.05] px-2 py-1 text-[10px] capitalize text-white/40">{item.reviewStatus}</span>
        </div>
      ) : (
        <div className="relative aspect-[16/7] w-full overflow-hidden bg-white/[0.035]">
          {previewUrl ? (
            <SafeImage
              src={previewUrl}
              alt=""
              className="h-full w-full object-cover"
              fallback={<div className="flex h-full items-center justify-center text-xs font-semibold uppercase tracking-wide text-white/25">Website page</div>}
            />
          ) : (
            <div className="flex h-full items-center justify-center text-xs font-semibold uppercase tracking-wide text-white/25">Website page</div>
          )}
          <span className="absolute right-3 top-3 rounded-full border border-white/10 bg-black/50 px-2 py-1 text-[10px] capitalize text-white/55 backdrop-blur">{item.reviewStatus}</span>
        </div>
      )}
      <div className="p-4">
        {!isSocial && <h3 className="text-sm font-semibold leading-5 text-white/80">{item.title ?? "Discovery"}</h3>}
        <p className="mt-2 break-words text-sm leading-5 text-white/50">{item.content.slice(0, isSocial ? 300 : 700)}{item.content.length > (isSocial ? 300 : 700) ? "…" : ""}</p>
        <a href={item.sourceUrl} target="_blank" rel="noreferrer" className="mt-2 block truncate text-xs text-white/25 transition hover:text-white/50">Source: {item.sourceUrl}</a>
        <div className="mt-3 flex flex-wrap gap-2">
          {item.findingType === "page" && item.reviewStatus === "approved" && (
            <>
              <Link href={`/dashboard/content-studio?brandId=${encodeURIComponent(brandId)}&prefill=post&sourceUrl=${encodeURIComponent(item.sourceUrl)}&sourceTitle=${encodeURIComponent(item.title ?? "Website insight")}&sourceText=${encodeURIComponent(item.content.slice(0, 1200))}&returnTo=${encodeURIComponent(`/dashboard/brands/${brandId}/intelligence`)}`} className="rounded-lg bg-violet-600 px-3 py-2 text-xs font-bold text-white shadow-sm hover:bg-violet-700">Turn into post</Link>
              <Link href={`/dashboard/content-studio?brandId=${encodeURIComponent(brandId)}&prefill=template&sourceUrl=${encodeURIComponent(item.sourceUrl)}&sourceTitle=${encodeURIComponent(item.title ?? "Website insight")}&sourceText=${encodeURIComponent(item.content.slice(0, 1200))}&returnTo=${encodeURIComponent(`/dashboard/brands/${brandId}/intelligence`)}`} className="rounded-lg border border-violet-200 bg-violet-50 px-3 py-2 text-xs font-bold text-violet-800 hover:bg-violet-100">Use template</Link>
            </>
          )}
          {item.reviewStatus !== "approved" && <form action={reviewFindingAction.bind(null, brandId, item.id, "approved")}><button className="rounded-lg border border-white/[0.09] bg-white/[0.03] px-2.5 py-1.5 text-xs font-semibold text-white/55 transition hover:bg-white/[0.08] hover:text-white">Approve</button></form>}
          {item.reviewStatus !== "pending" && <form action={reviewFindingAction.bind(null, brandId, item.id, "pending")}><button className="rounded-lg border border-white/[0.09] bg-white/[0.03] px-2.5 py-1.5 text-xs text-white/40 transition hover:bg-white/[0.08] hover:text-white">Pending</button></form>}
          {item.reviewStatus !== "rejected" && <form action={reviewFindingAction.bind(null, brandId, item.id, "rejected")}><button className="rounded-md border px-2.5 py-1.5 text-xs">Reject</button></form>}
          {item.reviewStatus !== "approved" && <form action={approveFindingAction.bind(null, brandId, item.id)}><button className="rounded-lg bg-white px-2.5 py-1.5 text-xs font-bold text-zinc-950 transition hover:bg-zinc-100">Add to Brand Brain</button></form>}
        </div>
      </div>
    </article>
  );
}

function SocialIcon({ platform }: { platform: string }) {
  const key = platform.toLowerCase();
  return <span aria-hidden="true" className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-white/[0.09] bg-white/[0.05] text-sm font-bold text-white/70"><SocialPlatformIcon platform={key} size={20} /></span>;
}

function Stat({ label, value }: { label: string; value: string }) { return <div className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-4 shadow-[0_18px_50px_rgba(0,0,0,.12)]"><p className="text-[10px] font-bold uppercase tracking-[0.18em] text-white/30">{label}</p><p className="mt-2 text-xl font-bold capitalize text-white/85">{value}</p></div>; }
function Banner({ text, error = false }: { text: string; error?: boolean }) { return <div role={error ? "alert" : "status"} className={`mt-5 rounded-xl border px-4 py-3 text-sm ${error ? "border-red-300/15 bg-red-400/[0.07] text-red-200" : "border-white/[0.08] bg-white/[0.025] text-white/55"}`}>{text}</div>; }
