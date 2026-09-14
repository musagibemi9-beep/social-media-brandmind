"use client";

import { use, useEffect, useState } from "react";
import type { SocialAccountSummary, SocialPlatform } from "@/lib/social/social-account-types";

const platforms: Array<{ id: SocialPlatform; name: string; description: string }> = [
  { id: "facebook", name: "Facebook", description: "Connect Facebook Pages for publishing." },
  { id: "instagram", name: "Instagram", description: "Connect an Instagram professional account through Meta." },
  { id: "linkedin", name: "LinkedIn", description: "Connect a LinkedIn account for publishing." },
  { id: "bluesky", name: "Bluesky", description: "Credential-based connection will be added separately." },
];

export default function SocialAccountsPage({ params }: { params: Promise<{ brandId: string }> }) {
  const { brandId } = use(params);
  const [accounts, setAccounts] = useState<SocialAccountSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function loadAccounts() {
    setLoading(true);
    try {
      const response = await fetch(`/api/social/accounts?brandId=${encodeURIComponent(brandId)}`, { cache: "no-store" });
      const data = await response.json() as { accounts?: SocialAccountSummary[]; error?: string };
      if (!response.ok) throw new Error(data.error ?? "Unable to load social accounts.");
      setAccounts(data.accounts ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to load social accounts.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void loadAccounts(); }, [brandId]);
  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    const connected = query.get("connected");
    const connectionError = query.get("error");
    if (connected) setMessage(`${connected} connected successfully.`);
    if (connectionError) setError(connectionError);
    if (connected || connectionError) window.history.replaceState({}, "", `/dashboard/brands/${brandId}/social-accounts`);
  }, [brandId]);

  function connect(platform: SocialPlatform) {
    if (platform === "bluesky") {
      setError("Bluesky connection is not enabled yet.");
      return;
    }
    window.location.href = `/api/social/oauth/${platform}/start?brandId=${encodeURIComponent(brandId)}`;
  }

  async function disconnect(accountId: string) {
    setBusy(accountId);
    setError("");
    try {
      const response = await fetch(`/api/social/accounts/${encodeURIComponent(accountId)}?brandId=${encodeURIComponent(brandId)}`, { method: "DELETE" });
      const data = await response.json() as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "Unable to disconnect account.");
      setAccounts((current) => current.filter((account) => account.id !== accountId));
      setMessage("Account disconnected.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to disconnect account.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <main className="mx-auto max-w-6xl p-6">
      <div>
        <h1 className="text-2xl font-semibold">Social Accounts</h1>
        <p className="mt-2 text-sm text-gray-600">Connect publishing destinations to this brand. Provider tokens remain server-side.</p>
      </div>
      {message && <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700">{message}</div>}
      {error && <div className="mt-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</div>}
      <section className="mt-8 grid gap-4 md:grid-cols-2">
        {platforms.map((platform) => {
          const connected = accounts.filter((account) => account.platform === platform.id);
          return (
            <article key={platform.id} className="rounded-2xl border bg-white p-5 shadow-sm">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 className="font-semibold">{platform.name}</h2>
                  <p className="mt-1 text-sm text-gray-600">{platform.description}</p>
                </div>
                <button onClick={() => connect(platform.id)} className="rounded-xl bg-black px-4 py-2 text-sm font-medium text-white">Connect</button>
              </div>
              <div className="mt-5 space-y-3">
                {loading ? <p className="text-sm text-gray-500">Loading…</p> : connected.length === 0 ? <p className="text-sm text-gray-500">Not connected.</p> : connected.map((account) => (
                  <div key={account.id} className="flex items-center justify-between rounded-xl border p-3">
                    <div>
                      <p className="text-sm font-medium">{account.accountName ?? account.username ?? account.providerAccountId}</p>
                      <p className="text-xs text-gray-500">{account.status}</p>
                    </div>
                    <button disabled={busy === account.id} onClick={() => disconnect(account.id)} className="rounded-lg border px-3 py-1.5 text-xs disabled:opacity-50">{busy === account.id ? "Disconnecting…" : "Disconnect"}</button>
                  </div>
                ))}
              </div>
            </article>
          );
        })}
      </section>
    </main>
  );
}
