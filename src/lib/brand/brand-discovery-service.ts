import { createClient } from "@/lib/supabase/server";
import { isDiscoveryWebUrl, readPublicDiscoveryPage } from "./public-discovery-http";
import {
  extractPageSignals,
  extractRelatedNames,
  extractSocialProfiles,
  isCrawlableUrl,
  normalizeCrawlUrl,
  prioritizeUrl,
  type PageSignals,
} from "@/lib/brand/brand-discovery";

export type CrawlMode = "controlled" | "full";
export type ReviewStatus = "approved" | "pending" | "rejected";
export type FindingType = "page" | "related_name" | "social_profile";

export interface DiscoveryRun { id: string; brandId: string; rootUrl: string; crawlMode: CrawlMode; status: "running" | "completed" | "failed"; pagesScanned: number; findingsCount: number; errorSummary: string | null; createdAt: string; completedAt: string | null; }
export interface DiscoveryFinding { id: string; runId: string; brandId: string; findingType: FindingType; title: string | null; content: string; sourceUrl: string; confidence: "high" | "medium" | "low"; reviewStatus: ReviewStatus; metadata: Record<string, unknown>; }
const PAGE_LIMITS: Record<CrawlMode, number> = { controlled: 20, full: 100 };

function mapRun(row: Record<string, unknown>): DiscoveryRun { return { id: String(row.id), brandId: String(row.brand_id), rootUrl: String(row.root_url), crawlMode: row.crawl_mode as CrawlMode, status: row.status as DiscoveryRun["status"], pagesScanned: Number(row.pages_scanned ?? 0), findingsCount: Number(row.findings_count ?? 0), errorSummary: (row.error_summary as string | null) ?? null, createdAt: String(row.created_at), completedAt: (row.completed_at as string | null) ?? null }; }
function mapFinding(row: Record<string, unknown>): DiscoveryFinding { return { id: String(row.id), runId: String(row.run_id), brandId: String(row.brand_id), findingType: row.finding_type as FindingType, title: (row.title as string | null) ?? null, content: String(row.content), sourceUrl: String(row.source_url), confidence: row.confidence as DiscoveryFinding["confidence"], reviewStatus: row.review_status as ReviewStatus, metadata: (row.metadata as Record<string, unknown>) ?? {} }; }

async function fetchPage(url: URL, root: URL): Promise<{ signals: PageSignals; url: string } | null> {
  try {
    let current = url;
    for (let redirects = 0; redirects <= 3; redirects++) {
      if (!isCrawlableUrl(current, root) || !isDiscoveryWebUrl(current)) return null;
      const result = await readPublicDiscoveryPage(current);
      if (!result) return null;
      if ("html" in result) return { signals: extractPageSignals(result.html, current.toString()), url: current.toString() };
      const next = new URL(result.redirect, current);
      if (current.protocol === "https:" && next.protocol !== "https:") return null;
      current = next;
    }
    return null;
  } catch { return null; }
}

function normalizedUrlKey(value: string): string { try { const url = normalizeCrawlUrl(value); url.search = ""; return url.toString().replace(/\/$/, "").toLowerCase(); } catch { return value.toLowerCase(); } }

export async function startBrandDiscovery(brandId: string, mode: CrawlMode): Promise<{ runId: string }> {
  const supabase = await createClient();
  const { data: claimsData, error: claimsError } = await supabase.auth.getClaims();
  if (claimsError || !claimsData?.claims?.sub) throw new Error("Authentication required.");
  const { data: brand, error: brandError } = await supabase.from("brands").select("id, website_url, status").eq("id", brandId).maybeSingle();
  if (brandError) throw new Error("Unable to load brand.");
  if (!brand || brand.status === "archived") throw new Error("Brand not found.");
  if (!brand.website_url) throw new Error("Add a website URL to this brand first.");
  const root = normalizeCrawlUrl(brand.website_url);
  if (!isDiscoveryWebUrl(root)) throw new Error("A public website domain is required.");
  const { data: run, error: runError } = await supabase.from("brand_discovery_runs").insert({ brand_id: brandId, root_url: root.toString(), crawl_mode: mode, created_by: claimsData.claims.sub }).select("id").single();
  if (runError || !run) throw new Error("Unable to start website discovery.");
  const runId = String(run.id);
  const visited = new Set<string>();
  const queued = new Set<string>([normalizedUrlKey(root.toString())]);
  const relatedNamesSeen = new Set<string>();
  const socialProfilesSeen = new Set<string>();
  const pagesSeen = new Set<string>();
  const queue: URL[] = [root];
  let pagesScanned = 0;
  let findingsCount = 0;
  let failures = 0;
  let attempted = 0;
  const startedAtMs = Date.now();
  const DISCOVERY_BUDGET_MS = 45_000;
  let budgetTruncated = false;

  try {
    while (queue.length > 0 && attempted < PAGE_LIMITS[mode]) {
      if (Date.now() - startedAtMs > DISCOVERY_BUDGET_MS) {
        budgetTruncated = true;
        break;
      }
      queue.sort((a, b) => prioritizeUrl(b) - prioritizeUrl(a));
      const batch = queue.splice(0, Math.min(4, PAGE_LIMITS[mode] - attempted));
      attempted += batch.length;
      const results = await Promise.all(batch.map(async (url) => ({ url, result: await fetchPage(url, root) })));
      for (const { url, result } of results) {
        const key = normalizedUrlKey(url.toString());
        if (visited.has(key)) continue;
        visited.add(key);
        if (!result) { failures += 1; continue; }
        const pageUrl = result.url;
        const pageKey = normalizedUrlKey(pageUrl);
        if (pagesSeen.has(pageKey)) continue;
        pagesSeen.add(pageKey);
        pagesScanned += 1;
        const signals = result.signals;
        const pageContent = [signals.description, signals.text].filter(Boolean).join("\n\n").slice(0, 8000);
        if (pageContent) {
          const { error } = await supabase.from("brand_discovery_findings").insert({ run_id: runId, brand_id: brandId, finding_type: "page", title: signals.title || new URL(pageUrl).pathname, content: pageContent, source_url: pageUrl, confidence: "high", metadata: { headings: signals.headings.slice(0, 20), description: signals.description, previewUrl: signals.metadata["og:image"] ?? signals.metadata["twitter:image"] ?? null } });
          if (!error) findingsCount += 1;
        }
        for (const name of extractRelatedNames(signals.title, signals.headings, signals.metadata).slice(0, 8)) {
          const nameKey = name.toLowerCase();
          if (relatedNamesSeen.has(nameKey)) continue;
          relatedNamesSeen.add(nameKey);
          const { error } = await supabase.from("brand_discovery_findings").insert({ run_id: runId, brand_id: brandId, finding_type: "related_name", title: name, content: `Publicly discovered brand-related name: ${name}`, source_url: pageUrl, confidence: signals.metadata["og:site_name"]?.toLowerCase() === nameKey ? "high" : "medium", metadata: { pageTitle: signals.title, previewUrl: signals.metadata["og:image"] ?? signals.metadata["twitter:image"] ?? null } });
          if (!error) findingsCount += 1;
        }
        for (const social of extractSocialProfiles(signals.links)) {
          const socialKey = social.platform + ":" + normalizedUrlKey(social.url);
          if (socialProfilesSeen.has(socialKey)) continue;
          socialProfilesSeen.add(socialKey);
          const { error } = await supabase.from("brand_discovery_findings").insert({ run_id: runId, brand_id: brandId, finding_type: "social_profile", title: `${social.platform} profile`, content: social.url, source_url: pageUrl, confidence: "high", metadata: { platform: social.platform, profileUrl: social.url } });
          if (!error) findingsCount += 1;
        }
        for (const rawLink of signals.links.slice(0, 500)) {
          try {
            const link = normalizeCrawlUrl(rawLink);
            const linkKey = normalizedUrlKey(link.toString());
            if (queued.size < 1000 && !visited.has(linkKey) && !queued.has(linkKey) && isCrawlableUrl(link, root) && isDiscoveryWebUrl(link)) { queued.add(linkKey); queue.push(link); }
          } catch { /* ignore malformed links */ }
        }
      }
      await supabase.from("brand_discovery_runs").update({ pages_scanned: pagesScanned, findings_count: findingsCount }).eq("id", runId);
    }
    const status = pagesScanned > 0 ? "completed" : "failed";
    const summaryParts: string[] = [];
    if (failures > 0) summaryParts.push(`${failures} page fetches could not be read.`);
    if (budgetTruncated) summaryParts.push("Stopped cleanly at execution time budget with scanned pages saved.");
    const summary = summaryParts.length ? summaryParts.join(" ") : null;
    await supabase.from("brand_discovery_runs").update({ status, pages_scanned: pagesScanned, findings_count: findingsCount, error_summary: summary, completed_at: new Date().toISOString() }).eq("id", runId);
  } catch {
    await supabase.from("brand_discovery_runs").update({ status: "failed", pages_scanned: pagesScanned, findings_count: findingsCount, error_summary: "Discovery stopped unexpectedly.", completed_at: new Date().toISOString() }).eq("id", runId);
    throw new Error("Website discovery failed.");
  }
  return { runId };
}

export async function getLatestBrandDiscovery(brandId: string): Promise<DiscoveryRun | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("brand_discovery_runs").select("*").eq("brand_id", brandId).order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (error) throw new Error("Unable to load discovery run.");
  return data ? mapRun(data) : null;
}

export async function listBrandDiscoveryFindings(brandId: string, runId?: string): Promise<DiscoveryFinding[]> {
  const supabase = await createClient();
  let query = supabase.from("brand_discovery_findings").select("*").eq("brand_id", brandId).order("created_at", { ascending: true });
  if (runId) query = query.eq("run_id", runId);
  else { const latest = await getLatestBrandDiscovery(brandId); if (!latest) return []; query = query.eq("run_id", latest.id); }
  const { data, error } = await query;
  if (error) throw new Error("Unable to load discovery findings.");
  return (data ?? []).map(mapFinding);
}

export async function getDiscoveryAnalysisMaterial(brandId: string, runId?: string): Promise<{ runId: string; sourceMaterial: string }> {
  const run = runId ? await (async () => {
    const supabase = await createClient();
    const { data, error } = await supabase.from("brand_discovery_runs").select("*").eq("id", runId).eq("brand_id", brandId).maybeSingle();
    if (error || !data) throw new Error("Discovery run not found.");
    return mapRun(data);
  })() : await getLatestBrandDiscovery(brandId);
  if (!run) throw new Error("No website discovery run exists.");
  if (run.status !== "completed") throw new Error("Website discovery is not complete.");
  const findings = await listBrandDiscoveryFindings(brandId, run.id);
  const sections = findings.map((finding) => [
    `[${finding.findingType}] ${finding.title ?? "Discovery"}`,
    `Source: ${finding.sourceUrl}`,
    finding.content,
  ].join("\n"));
  const sourceMaterial = sections.join("\n\n").slice(0, 30000);
  if (!sourceMaterial.trim()) throw new Error("Website discovery produced no analyzable material.");
  return { runId: run.id, sourceMaterial };
}

export async function setDiscoveryFindingReviewStatus(brandId: string, findingId: string, status: ReviewStatus): Promise<void> {
  const supabase = await createClient();
  const { error } = await supabase.from("brand_discovery_findings").update({ review_status: status }).eq("id", findingId).eq("brand_id", brandId);
  if (error) throw new Error("Unable to update discovery review status.");
}

export async function approveDiscoveryFindingIntoKnowledge(brandId: string, findingId: string): Promise<void> {
  const supabase = await createClient();
  const { data: claimsData, error: claimsError } = await supabase.auth.getClaims();
  if (claimsError || !claimsData?.claims?.sub) throw new Error("Authentication required.");
  const { data: finding, error: findingError } = await supabase.from("brand_discovery_findings").select("*").eq("id", findingId).eq("brand_id", brandId).maybeSingle();
  if (findingError || !finding) throw new Error("Discovery finding not found.");
  const knowledgeType = finding.finding_type === "page" ? "source" : "other";
  const { error: knowledgeError } = await supabase.from("brand_knowledge").insert({ brand_id: brandId, title: finding.title, knowledge_type: knowledgeType, content: finding.content, source_url: finding.source_url, source_type: "website", metadata: { discoveryFindingId: findingId, discoveryType: finding.finding_type, ...(finding.metadata ?? {}) }, approved: true, review_status: "approved", created_by: claimsData.claims.sub });
  if (knowledgeError) throw new Error("Unable to add discovery to Brand Knowledge.");
  await setDiscoveryFindingReviewStatus(brandId, findingId, "approved");
}
