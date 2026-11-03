import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

type BlueskyAccount = {
  id: string;
  brand_id: string;
  provider_account_id: string;
  username: string | null;
  metadata: Record<string, unknown> | null;
};

function nonNegativeInteger(value: unknown): number | null {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : null;
}

export async function syncBlueskyProfileSnapshots(input: { brandIds?: string[] } = {}) {
  const admin = createAdminClient();
  let query = admin.from("social_accounts")
    .select("id,brand_id,provider_account_id,username,metadata")
    .eq("platform", "bluesky").eq("status", "connected").limit(50);
  if (input.brandIds) {
    const brandIds = [...new Set(input.brandIds.filter(Boolean))];
    if (!brandIds.length) return { attempted: 0, synced: 0, failed: 0, results: [] };
    query = query.in("brand_id", brandIds);
  }
  const { data: rows, error } = await query;
  if (error) throw new Error(error.message);

  const accounts = (rows ?? []).filter((row) =>
    !((row.metadata as Record<string, unknown> | null)?.brandmindArchived === true)
  ) as BlueskyAccount[];
  const results: Array<{ accountId: string; synced: boolean; error?: string }> = [];
  for (const account of accounts) {
    try {
      const url = new URL("https://public.api.bsky.app/xrpc/app.bsky.actor.getProfile");
      url.searchParams.set("actor", account.provider_account_id);
      const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(8000) });
      if (!response.ok) throw new Error("Bluesky profile request failed (" + response.status + ").");
      const payload = await response.json() as Record<string, unknown>;
      if (payload.did !== account.provider_account_id) throw new Error("Unexpected Bluesky account response.");
      const followers = nonNegativeInteger(payload.followersCount);
      if (followers === null) throw new Error("Bluesky follower count was unavailable.");
      const { error: saveError } = await admin.from("social_profile_snapshots").upsert({
        social_account_id: account.id,
        snapshot_date: new Date().toISOString().slice(0, 10),
        followers_count: followers,
        follows_count: nonNegativeInteger(payload.followsCount),
        posts_count: nonNegativeInteger(payload.postsCount),
        source: "bluesky-public-appview",
        collected_at: new Date().toISOString(),
      }, { onConflict: "social_account_id,snapshot_date" });
      if (saveError) throw new Error(saveError.message);
      results.push({ accountId: account.id, synced: true });
    } catch (error) {
      results.push({
        accountId: account.id, synced: false,
        error: error instanceof Error ? error.message.slice(0, 180) : "Bluesky profile sync failed.",
      });
    }
  }
  return {
    attempted: results.length,
    synced: results.filter((item) => item.synced).length,
    failed: results.filter((item) => !item.synced).length,
    results,
  };
}

export async function getBlueskyFollowerTrends(input: { brandIds: string[]; days?: number }) {
  const brandIds = [...new Set(input.brandIds.filter(Boolean))];
  if (!brandIds.length) return [];
  const admin = createAdminClient();
  const { data: accounts, error: accountError } = await admin.from("social_accounts")
    .select("id,brand_id,username,metadata")
    .eq("platform", "bluesky").eq("status", "connected")
    .in("brand_id", brandIds);
  if (accountError) throw new Error(accountError.message);
  const active = (accounts ?? []).filter((row) =>
    !((row.metadata as Record<string, unknown> | null)?.brandmindArchived === true)
  );
  if (!active.length) return [];

  const days = Math.min(Math.max(input.days ?? 30, 1), 365);
  const since = new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
  const { data: snapshots, error } = await admin.from("social_profile_snapshots")
    .select("social_account_id,snapshot_date,followers_count,follows_count,posts_count,collected_at")
    .in("social_account_id", active.map((row) => row.id))
    .gte("snapshot_date", since)
    .order("snapshot_date", { ascending: true });
  if (error) throw new Error(error.message);

  return active.map((account) => {
    const history = (snapshots ?? []).filter((row) => row.social_account_id === account.id);
    const first = history[0] ?? null;
    const latest = history.at(-1) ?? null;
    return {
      accountId: account.id,
      brandId: account.brand_id,
      username: account.username,
      followers: latest?.followers_count ?? null,
      following: latest?.follows_count ?? null,
      posts: latest?.posts_count ?? null,
      firstSampleDate: first?.snapshot_date ?? null,
      lastSampleDate: latest?.snapshot_date ?? null,
      followerChange: history.length >= 2
        ? latest!.followers_count - first!.followers_count
        : null,
      sampleDays: history.length,
    };
  });
}
