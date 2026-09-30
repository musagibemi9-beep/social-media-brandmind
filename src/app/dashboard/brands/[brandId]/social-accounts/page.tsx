"use client";

import { use, useEffect, useState } from "react";
import type { SocialAccountSummary, SocialPlatform } from "@/lib/social/social-account-types";

const platforms: Array<{ id: SocialPlatform; name: string; description: string }> = [
  { id: "linkedin", name: "LinkedIn", description: "Connect a LinkedIn account for publishing." },
  { id: "x", name: "X", description: "Connect X for publishing." },
  { id: "bluesky", name: "Bluesky", description: "Credential-based connection will be added separately." },
];

export default function SocialAccountsPage({ params }: { params: Promise<{ brandId: string }> }) {
  const { brandId } = use(params);
  const [accounts, setAccounts] = useState<SocialAccountSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [candidates, setCandidates] = useState<Array<{ id: string; platform: string; account_name: string | null; username: string | null; provider_account_id: string; profile_url: string | null }>>([]);
  const [selectedCandidates, setSelectedCandidates] = useState<string[]>([]);
  const [selecting, setSelecting] = useState(false);
  const [blueskyOpen, setBlueskyOpen] = useState(false);
  const [blueskyIdentifier, setBlueskyIdentifier] = useState("");
  const [blueskyPassword, setBlueskyPassword] = useState("");
  const [blueskyBusy, setBlueskyBusy] = useState(false);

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
    if (query.get("select")) void loadCandidates();
    if (connected || connectionError || query.get("select")) window.history.replaceState({}, "", `/dashboard/brands/${brandId}/social-accounts`);
  }, [brandId]);

  async function loadCandidates() {
    try {
      const response = await fetch(`/api/social/candidates?brandId=${encodeURIComponent(brandId)}`, { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Unable to load accounts.");
      setCandidates(data.candidates ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to load account candidates.");
    }
  }

  async function confirmCandidates() {
    if (!selectedCandidates.length) return;
    setSelecting(true);
    setError("");
    try {
      const response = await fetch("/api/social/candidates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ candidateIds: selectedCandidates }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Unable to connect selected accounts.");
      setCandidates([]);
      setSelectedCandidates([]);
      setMessage(`${data.connected} account(s) connected.`);
      await loadAccounts();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to connect selected accounts.");
    } finally {
      setSelecting(false);
    }
  }

  function connect(platform: SocialPlatform) {
    if (platform === "bluesky") {
      setError("Bluesky connection is not enabled yet.");
      return;
    }
    window.location.href = `/api/social/oauth/${platform}/start?brandId=${encodeURIComponent(brandId)}`;
  }

  async function connectBluesky() {
    setBlueskyBusy(true); setError("");
    try {
      const response = await fetch("/api/social/bluesky/connect", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ brandId, identifier: blueskyIdentifier, appPassword: blueskyPassword }) });
      const data = await response.json() as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "Unable to connect Bluesky.");
      setBlueskyIdentifier(""); setBlueskyPassword(""); setBlueskyOpen(false); setMessage("Bluesky connected successfully."); await loadAccounts();
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to connect Bluesky."); }
    finally { setBlueskyBusy(false); }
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

  const metaAccounts = accounts.filter((account) => account.platform === "facebook" || account.platform === "instagram");

  return (
    <main className="min-h-[calc(100vh-4.25rem)] bg-[radial-gradient(circle_at_78%_0%,rgba(124,58,237,.12),transparent_30rem),radial-gradient(circle_at_10%_20%,rgba(34,211,238,.05),transparent_25rem)] px-4 py-6 text-white sm:px-6 lg:px-8 lg:py-8">
      <div>
        <h1 className="text-2xl font-semibold">Social Accounts</h1>
        <p className="mt-3 max-w-3xl text-sm leading-6 text-white/40">Connect your social platforms. For Facebook and Instagram, one Meta connection brings your business Pages and Instagram accounts into BrandMind.</p>
      </div>

      {message && <div className="mt-5 rounded-xl border border-emerald-300/15 bg-emerald-400/[0.07] p-4 text-sm text-emerald-200">{message}</div>}
      {error && <div className="mt-5 rounded-xl border border-red-300/15 bg-red-400/[0.07] p-4 text-sm text-red-200">{error}</div>}

      {candidates.length > 0 && (
        <section className="mt-6 rounded-[24px] border border-violet-300/15 bg-violet-400/[0.04] p-5 shadow-[0_20px_60px_rgba(0,0,0,.13)]">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <h2 className="font-semibold text-white/90">Choose your Meta accounts</h2>
              <p className="mt-2 text-sm leading-6 text-white/35">Select the Facebook Pages and Instagram accounts you want BrandMind to manage.</p>
            </div>
            <button onClick={confirmCandidates} disabled={selecting || !selectedCandidates.length} className="rounded-xl bg-white px-4 py-2 text-sm font-bold text-zinc-950 transition hover:bg-zinc-100 disabled:opacity-50">{selecting ? "Connecting…" : "Connect selected"}</button>
          </div>
          <div className="mt-5 grid gap-3 md:grid-cols-2">
            {candidates.map((candidate) => (
              <label key={candidate.id} className="flex cursor-pointer items-center gap-3 rounded-xl border border-white/[0.08] bg-white/[0.025] p-4 transition hover:bg-white/[0.06]">
                <input type="checkbox" checked={selectedCandidates.includes(candidate.id)} onChange={() => setSelectedCandidates((current) => current.includes(candidate.id) ? current.filter((id) => id !== candidate.id) : [...current, candidate.id])} />
                <div>
                  <p className="text-sm font-semibold text-white/80">{candidate.account_name ?? candidate.username ?? candidate.provider_account_id}</p>
                  <p className="text-xs text-white/30">{candidate.platform === "facebook" ? "Facebook Page" : "Instagram professional account"}</p>
                </div>
              </label>
            ))}
          </div>
        </section>
      )}

      <section className="mt-6 grid gap-4 md:grid-cols-2">
        <article className="rounded-[24px] border border-violet-300/15 bg-violet-400/[0.04] p-5 shadow-[0_20px_60px_rgba(0,0,0,.13)] md:col-span-2">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <h2 className="font-semibold text-white/90">Meta Business</h2>
              <p className="mt-1 text-sm text-white/40">Connect once to bring your Facebook Pages and Instagram accounts into BrandMind.</p>
            </div>
            <button onClick={() => connect("facebook")} className="rounded-xl bg-white px-5 py-2.5 text-sm font-bold text-zinc-950 transition hover:bg-zinc-100">Connect Meta Business</button>
          </div>
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            {loading ? <p className="text-sm text-white/30">Loading…</p> : metaAccounts.length === 0 ? <p className="text-sm text-white/30">No Meta accounts connected.</p> : metaAccounts.map((account) => (
              <div key={account.id} className="flex items-center justify-between rounded-xl border border-white/[0.08] bg-white/[0.02] p-3">
                <div>
                  <p className="text-sm font-medium text-white/75">{account.accountName ?? account.username ?? account.providerAccountId}</p>
                  <p className="text-xs text-white/35">{account.platform === "facebook" ? "Facebook Page" : "Instagram account"} · {account.status}</p>
                </div>
                <button disabled={busy === account.id} onClick={() => disconnect(account.id)} className="rounded-lg border border-white/[0.09] bg-white/[0.03] px-3 py-1.5 text-xs text-white/50 transition hover:bg-white/[0.08] hover:text-white disabled:opacity-50">{busy === account.id ? "Disconnecting…" : "Disconnect"}</button>
              </div>
            ))}
          </div>
        </article>

        {platforms.map((platform) => {
          const connected = accounts.filter((account) => account.platform === platform.id);
          return (
            <article key={platform.id} className="rounded-[24px] border border-white/[0.08] bg-white/[0.025] p-5 shadow-[0_20px_60px_rgba(0,0,0,.13)]">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 className="font-semibold text-white/90">{platform.name}</h2>
                  <p className="mt-1 text-sm text-white/40">{platform.description}</p>
                </div>
                {platform.id === "bluesky" ? <button onClick={() => setBlueskyOpen((v) => !v)} className="rounded-xl bg-white px-4 py-2 text-sm font-bold text-zinc-950 transition hover:bg-zinc-100">{blueskyOpen ? "Close" : "Connect"}</button> : <button onClick={() => connect(platform.id)} className="rounded-xl bg-white px-4 py-2 text-sm font-bold text-zinc-950 transition hover:bg-zinc-100">Connect</button>}
              </div>
              {platform.id === "bluesky" && blueskyOpen && <div className="mt-5 rounded-xl border border-white/[0.08] bg-white/[0.03] p-4"><p className="text-xs text-white/40">Use your Bluesky handle/email and an app password. BrandMind stores the session tokens encrypted.</p><input value={blueskyIdentifier} onChange={(e) => setBlueskyIdentifier(e.target.value)} placeholder="Bluesky handle or email" className="mt-3 w-full rounded-lg border border-white/[0.1] bg-black/20 px-3 py-2 text-sm text-white outline-none" /><input type="password" value={blueskyPassword} onChange={(e) => setBlueskyPassword(e.target.value)} placeholder="App password" className="mt-2 w-full rounded-lg border border-white/[0.1] bg-black/20 px-3 py-2 text-sm text-white outline-none" /><button onClick={connectBluesky} disabled={blueskyBusy || !blueskyIdentifier || !blueskyPassword} className="mt-3 rounded-lg bg-white px-4 py-2 text-sm font-bold text-zinc-950 disabled:opacity-50">{blueskyBusy ? "Connecting…" : "Connect Bluesky"}</button></div>}
              <div className="mt-5 space-y-3">
                {loading ? <p className="text-sm text-white/30">Loading…</p> : connected.length === 0 ? <p className="text-sm text-white/30">Not connected.</p> : connected.map((account) => (
                  <div key={account.id} className="flex items-center justify-between rounded-xl border border-white/[0.08] bg-white/[0.02] p-3">
                    <div>
                      <p className="text-sm font-medium text-white/75">{account.accountName ?? account.username ?? account.providerAccountId}</p>
                      <p className="text-xs text-white/35">{account.status}</p>
                    </div>
                    <button disabled={busy === account.id} onClick={() => disconnect(account.id)} className="rounded-lg border border-white/[0.09] bg-white/[0.03] px-3 py-1.5 text-xs text-white/50 transition hover:bg-white/[0.08] hover:text-white disabled:opacity-50">{busy === account.id ? "Disconnecting…" : "Disconnect"}</button>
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
