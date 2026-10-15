import type { ResearchBackend, ResearchSource } from "@/lib/ai/decision-loop";

type BraveResult = {
  title?: string;
  url?: string;
  description?: string;
};

export class BraveResearchBackend implements ResearchBackend {
  constructor(private readonly apiKey: string) {}

  async search(query: string): Promise<ResearchSource[]> {
    const normalized = query.trim().slice(0, 240);
    if (!normalized) return [];

    const url = new URL("https://api.search.brave.com/res/v1/web/search");
    url.searchParams.set("q", normalized);
    url.searchParams.set("count", "5");
    const response = await fetch(url, {
      headers: {
        Accept: "application/json",
        "X-Subscription-Token": this.apiKey,
      },
      signal: AbortSignal.timeout(12_000),
    });
    if (!response.ok) throw new Error(`Web research returned HTTP ${response.status}.`);

    const payload = await response.json() as { web?: { results?: BraveResult[] } };
    return (payload.web?.results ?? []).flatMap((item) => {
      if (typeof item.url !== "string" || !/^https?:\/\//i.test(item.url)) return [];
      return [{
        title: typeof item.title === "string" ? item.title.slice(0, 300) : "Untitled result",
        url: item.url,
        snippet: typeof item.description === "string" ? item.description.slice(0, 4000) : "",
        retrievedAt: new Date().toISOString(),
      }];
    });
  }
}

export function getResearchBackend(): ResearchBackend | undefined {
  // Zero-cost by default: an API key alone must never trigger a potentially billable search.
  if (process.env.BRANDMIND_ENABLE_FREE_WEB_RESEARCH !== "true") return undefined;
  const apiKey = process.env.BRAVE_SEARCH_API_KEY;
  return apiKey ? new BraveResearchBackend(apiKey) : undefined;
}
