"use client";

import { use, useEffect, useState } from "react";
import type { SocialAccountSummary, SocialPlatform } from "@/lib/social/social-account-types";
import PinterestBoardPicker from "./pinterest-board-picker";

const platforms: Array<{ id: SocialPlatform; name: string; description: string }> = [
  { id: "linkedin", name: "LinkedIn", description: "Connect a LinkedIn account for publishing." },
  { id: "x", name: "X", description: "Connect X for publishing." },
  { id: "tiktok", name: "TikTok", description: "Connect TikTok for video publishing (developer approval required)." },
  { id: "google_business", name: "Google Business Profile", description: "Connect and manage an authorized Google Business location." },
  { id: "youtube", name: "YouTube", description: "Connect a YouTube channel with Google authorization." },
  { id: "pinterest", name: "Pinterest", description: "Connect an account, then choose the board where your image Pins belong." },
  { id: "threads", name: "Threads", description: "Connect Threads for text publishing (separate Meta Threads app required)." },
  { id: "bluesky", name: "Bluesky", description: "Connect Bluesky securely with OAuth." },
];

function accountStateTone(status: string) {
  if (status === "connected") return "text-emerald-200/75";
  if (status === "expired" || status === "revoked" || status === "error") return "text-rose-200/80";
  return "text-amber-200/75";
}

function analyticsStateTone(status: string) {
  if (status === "ready") return "text-emerald-200/70";
  if (status === "permission_required") return "text-amber-200/85";
  if (status === "error") return "text-rose-200/80";
  return "text-white/35";
}

function analyticsStateLabel(status: string) {
  if (status === "ready") return "Analytics ready";
  if (status === "permission_required") return "Analytics permission required";
  if (status === "unsupported") return "Analytics not enabled";
  if (status === "error") return "Analytics error";
  return "Analytics not checked";
}

export default function SocialAccountsPage({ params }: { params: Promise<{ brandId: string }> }) {
  const { brandId } = use(params);
  const [accounts, setAccounts] = useState<SocialAccountSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [checking, setChecking] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [candidates, setCandidates] = useState<Array<{ id: string; platform: string; account_name: string | null; username: string | null; provider_account_id: string; profile_url: string | null }>>([]);
  const [selectedCandidates, setSelectedCandidates] = useState<string[]>([]);
  const [selecting, setSelecting] = useState(false);
  const [blueskyOpen, setBlueskyOpen] = useState(false);
  const [blueskyIdentifier, setBlueskyIdentifier] = useState("");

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
    if (connected) setMessage(connected === "tiktok" && query.get("publishing") === "pending"
      ? "TikTok account connected. Direct video publishing is not yet verified for this account; TikTok permission or app approval may still be required."
      : `${connected} connected successfully.`);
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
        body: JSON.stringify({ brandId, candidateIds: selectedCandidates }),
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
    if (platform === "pinterest") {
      window.location.href = "/dashboard/social-accounts?brandId=" + encodeURIComponent(brandId) + "&setup=pinterest";
      return;
    }
    if (platform === "bluesky") {
      setBlueskyOpen(true);
      return;
    }
    window.location.href = `/api/social/oauth/${platform}/start?brandId=${encodeURIComponent(brandId)}`;
  }

  function reconnect(account: SocialAccountSummary) {
    setError("");
    if (account.platform === "bluesky") {
      setBlueskyIdentifier(account.username ?? "");
      setBlueskyOpen(true);
      return;
    }
    connect(account.platform);
  }

  function connectBluesky() {
    if (!blueskyIdentifier.trim()) return;
    window.location.href = `/api/social/oauth/bluesky/start?brandId=${encodeURIComponent(brandId)}&handle=${encodeURIComponent(blueskyIdentifier.trim())}`;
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

  async function checkConnection(accountId: string) {
    setChecking(accountId);
    setError("");
    setMessage("");
    try {
      const response = await fetch(`/api/social/accounts/${encodeURIComponent(accountId)}/health?brandId=${encodeURIComponent(brandId)}`, { method: "POST" });
      const data = await response.json() as {
        provider?: { ok?: boolean; needsReconnect?: boolean; error?: unknown };
        error?: string;
      };
      if (!response.ok) throw new Error(data.error ?? "Unable to check social account.");

      if (data.provider?.ok) setMessage("Connection verified with the provider.");
      else if (data.provider?.needsReconnect) setError("Authorization is no longer valid. Reconnect this account.");
      else setError(typeof data.provider?.error === "string" ? data.provider.error : "The provider health check failed.");

      await loadAccounts();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to check social account.");
    } finally {
      setChecking(null);
    }
  }

  const metaAccounts = accounts.filter((account) => account.platform === "facebook" || account.platform === "instagram");

  return (
    <main className="bm-brand-detail-page min-h-[calc(100vh-4.25rem)] bg-[radial-gradient(circle_at_78%_0%,rgba(124,58,237,.12),transparent_30rem),radial-gradient(circle_at_10%_20%,rgba(34,211,238,.05),transparent_25rem)] px-4 py-6 text-white sm:px-6 lg:px-8 lg:py-8">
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
                  <p className="text-xs text-white/30">{candidate.platform === "linkedin" ? "LinkedIn company Page" : candidate.platform === "facebook" ? "Facebook Page" : candidate.platform === "google_business" ? "Google Business location" : "Instagram professional account"}</p>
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
              <div key={account.id} className={`rounded-xl border ${account.status === "connected" ? "border-white/[0.08]" : "border-rose-300/20"} bg-white/[0.02] p-3`}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-white/75">{account.accountName ?? account.username ?? account.providerAccountId}</p>
                    <p className={`mt-1 text-xs ${accountStateTone(account.status)}`}>{account.platform === "facebook" ? "Facebook Page" : "Instagram account"} · {account.status}</p>
                    <p className={`mt-1 text-[11px] font-semibold ${analyticsStateTone(account.analyticsStatus)}`}>{analyticsStateLabel(account.analyticsStatus)}</p>
                    {account.analyticsStatus === "permission_required" ? <p className="mt-2 text-[11px] leading-4 text-amber-100/60">Publishing is connected. Performance metrics need additional provider permission or app review.</p> : null}
                    {account.analyticsStatus === "unsupported" && account.analyticsMessage ? <p className="mt-2 text-[11px] leading-4 text-white/40">{account.analyticsMessage}</p> : null}
                    {account.analyticsStatus === "error" && account.analyticsMessage ? <p className="mt-2 text-[11px] leading-4 text-rose-200/55">{account.analyticsMessage}</p> : null}
                    {account.lastError ? <p className="mt-2 text-[11px] leading-4 text-rose-200/55">{account.lastError}</p> : null}
                  </div>
                  <div className="flex shrink-0 gap-2">
                    <button disabled={checking === account.id} onClick={() => checkConnection(account.id)} className="rounded-lg border border-white/[0.09] bg-white/[0.03] px-3 py-1.5 text-xs text-white/55 transition hover:bg-white/[0.08] hover:text-white disabled:opacity-50">{checking === account.id ? "Checking…" : "Check"}</button>
                    {account.status !== "connected" ? <button onClick={() => connect("facebook")} className="rounded-lg bg-white px-3 py-1.5 text-xs font-bold text-zinc-950">Reconnect</button> : null}
                    <button disabled={busy === account.id} onClick={() => disconnect(account.id)} className="rounded-lg border border-white/[0.09] bg-white/[0.03] px-3 py-1.5 text-xs text-white/50 transition hover:bg-white/[0.08] hover:text-white disabled:opacity-50">{busy === account.id ? "Disconnecting…" : "Disconnect"}</button>
                  </div>
                </div>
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
                {platform.id === "bluesky" ? <button onClick={() => setBlueskyOpen((v) => !v)} className="rounded-xl bg-white px-4 py-2 text-sm font-bold text-zinc-950 transition hover:bg-zinc-100">{blueskyOpen ? "Close" : "Connect"}</button> : <button onClick={() => connect(platform.id)} className="rounded-xl bg-white px-4 py-2 text-sm font-bold text-zinc-950 transition hover:bg-zinc-100">{platform.id === "threads" && connected.some((account) => account.status === "connected") ? "Connect another" : platform.id === "threads" ? "Continue with Threads" : "Connect"}</button>}
              </div>
              {platform.id==="linkedin"&&<a className="mt-2 inline-block text-xs font-semibold underline" href={"/dashboard/linkedin-pages?brand="+encodeURIComponent(brandId)}>Company Pages</a>}
              {platform.id === "threads" ? <p className="mt-3 rounded-xl border border-sky-300/15 bg-sky-300/5 p-3 text-xs leading-5 text-white/65">On mobile, approval opens in the browser. If you are already signed in to Threads there, Meta may recognize your session. Connected accounts remain available without signing in for each post.</p> : null}
              {platform.id === "bluesky" && blueskyOpen && <div className="mt-5 rounded-xl border border-white/[0.08] bg-white/[0.03] p-4"><p className="text-xs text-white/40">Enter your Bluesky handle. BrandMind will send you to Bluesky to authorize access.</p><input value={blueskyIdentifier} onChange={(e) => setBlueskyIdentifier(e.target.value)} placeholder="yourname.bsky.social" className="mt-3 w-full rounded-lg border border-white/[0.1] bg-black/20 px-3 py-2 text-sm text-white outline-none" /><button onClick={connectBluesky} disabled={!blueskyIdentifier.trim()} className="mt-3 rounded-lg bg-white px-4 py-2 text-sm font-bold text-zinc-950 disabled:opacity-50">Continue to Bluesky</button></div>}
              <div className="mt-5 space-y-3">
                {loading ? <p className="text-sm text-white/30">Loading…</p> : connected.length === 0 ? <p className="text-sm text-white/30">Not connected.</p> : connected.map((account) => (
                  <div key={account.id} className={`rounded-xl border ${account.status === "connected" ? "border-white/[0.08]" : "border-rose-300/20"} bg-white/[0.02] p-3`}>
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-white/75">{account.accountName ?? account.username ?? account.providerAccountId}</p>
                        <p className={`mt-1 text-xs ${accountStateTone(account.status)}`}>{account.status}</p>
                        <p className={`mt-1 text-[11px] font-semibold ${analyticsStateTone(account.analyticsStatus)}`}>{analyticsStateLabel(account.analyticsStatus)}</p>
                        {account.analyticsStatus === "permission_required" ? <p className="mt-2 text-[11px] leading-4 text-amber-100/60">Publishing is connected, but analytics needs an additional provider permission.</p> : null}
                        {account.analyticsStatus === "unsupported" && account.analyticsMessage ? <p className="mt-2 text-[11px] leading-4 text-white/40">{account.analyticsMessage}</p> : null}
                        {account.analyticsStatus === "error" && account.analyticsMessage ? <p className="mt-2 text-[11px] leading-4 text-rose-200/55">{account.analyticsMessage}</p> : null}
                        {account.lastError ? <p className="mt-2 text-[11px] leading-4 text-rose-200/55">{account.lastError}</p> : null}
                      </div>
                      <div className="flex shrink-0 gap-2">
                        <button disabled={checking === account.id} onClick={() => checkConnection(account.id)} className="rounded-lg border border-white/[0.09] bg-white/[0.03] px-3 py-1.5 text-xs text-white/55 transition hover:bg-white/[0.08] hover:text-white disabled:opacity-50">{checking === account.id ? "Checking…" : "Check"}</button>
                        {account.status !== "connected" ? <button onClick={() => reconnect(account)} className="rounded-lg bg-white px-3 py-1.5 text-xs font-bold text-zinc-950">Reconnect</button> : null}
                        <button disabled={busy === account.id} onClick={() => disconnect(account.id)} className="rounded-lg border border-white/[0.09] bg-white/[0.03] px-3 py-1.5 text-xs text-white/50 transition hover:bg-white/[0.08] hover:text-white disabled:opacity-50">{busy === account.id ? "Disconnecting…" : "Disconnect"}</button>
                      </div>
                    </div>
                    {account.platform === "pinterest" && account.status === "connected" ? (
                      <PinterestBoardPicker brandId={brandId} accountId={account.id} />
                    ) : null}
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
