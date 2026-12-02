"use client";

import { useEffect, useState } from "react";
import type { SocialAccountSummary, SocialPlatform } from "@/lib/social/social-account-types";
import Link from "next/link";
import AppIcon from "@/components/app-icon";
import SocialPlatformIcon from "@/components/social-platform-icon";
import SocialAccountsControl from "../../../social-accounts/social-accounts-control";
import PinterestBoardPicker from "./pinterest-board-picker";
import type { ProviderCapability } from "@/lib/social/provider-capabilities";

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

export default function BrandSocialAccounts({brandId,brandName,instagramDirectReady,linkedInPagesReady,firstSetup,initialFilter="all",providerCapabilities,initialPlatform,returnTo}:{brandId:string;brandName:string;instagramDirectReady:boolean;linkedInPagesReady:boolean;firstSetup:boolean;initialFilter?:"all"|"connected"|"attention";providerCapabilities?:Record<string,ProviderCapability>;initialPlatform?:string;returnTo?:string}) {
  const [accounts, setAccounts] = useState<SocialAccountSummary[]>([]);
  const [accountFilter, setAccountFilter] = useState<"all" | "connected" | "attention">(initialFilter);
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
  const [blueskyReconnectAccountId, setBlueskyReconnectAccountId] = useState<string | null>(null);
  const [nowMs] = useState(() => Date.now());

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

  useEffect(() => {
    let active = true;
    void fetch(`/api/social/accounts?brandId=${encodeURIComponent(brandId)}`, { cache: "no-store" })
      .then(async (response) => {
        const data = await response.json() as { accounts?: SocialAccountSummary[]; error?: string };
        if (!response.ok) throw new Error(data.error ?? "Unable to load social accounts.");
        if (active) setAccounts(data.accounts ?? []);
      })
      .catch((e) => {
        if (active) setError(e instanceof Error ? e.message : "Unable to load social accounts.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [brandId]);

  useEffect(() => {
    let active = true;
    const query = new URLSearchParams(window.location.search);
    const connected = query.get("connected");
    const connectionError = query.get("error");
    const selectParam = query.get("select");
    queueMicrotask(() => {
      if (!active) return;
      if (connected) {
        setMessage(connected === "tiktok" && query.get("publishing") === "pending"
          ? "TikTok account connected. Direct video publishing is not yet verified for this account; TikTok permission or app approval may still be required."
          : `${connected} connected successfully.`);
      }
      if (connectionError) setError(connectionError);
    });
    if (selectParam) {
      void fetch(`/api/social/candidates?brandId=${encodeURIComponent(brandId)}`, { cache: "no-store" })
        .then(async (response) => {
          const data = await response.json();
          if (!response.ok) throw new Error(data.error ?? "Unable to load accounts.");
          if (active) setCandidates(data.candidates ?? []);
        })
        .catch((e) => {
          if (active) setError(e instanceof Error ? e.message : "Unable to load account candidates.");
        });
    }
    if (connected || connectionError || selectParam) {
      window.history.replaceState({}, "", `/dashboard/brands/${brandId}/social-accounts`);
    }
    return () => { active = false; };
  }, [brandId]);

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

  function connect(platform: SocialPlatform, reconnectAccountId?: string) {
    if (platform === "pinterest") {
      window.location.assign("/dashboard/brands/"+encodeURIComponent(brandId)+"/social-accounts?setup=pinterest");
      return;
    }
    if (platform === "bluesky") {
      setBlueskyReconnectAccountId(reconnectAccountId ?? null);
      setBlueskyOpen(true);
      return;
    }
    const reconnectParam = reconnectAccountId ? `&reconnectAccountId=${encodeURIComponent(reconnectAccountId)}` : "";
    window.location.assign(`/api/social/oauth/${platform}/start?brandId=${encodeURIComponent(brandId)}${reconnectParam}`);
  }

  function reconnect(account: SocialAccountSummary) {
    setError("");
    if (account.platform === "bluesky") {
      setBlueskyIdentifier(account.username ?? "");
      setBlueskyReconnectAccountId(account.id);
      setBlueskyOpen(true);
      return;
    }
    connect(account.platform, account.id);
  }

  function connectBluesky() {
    if (!blueskyIdentifier.trim()) return;
    const reconnectParam = blueskyReconnectAccountId ? `&reconnectAccountId=${encodeURIComponent(blueskyReconnectAccountId)}` : "";
    window.location.href = `/api/social/oauth/bluesky/start?brandId=${encodeURIComponent(brandId)}&handle=${encodeURIComponent(blueskyIdentifier.trim())}${reconnectParam}`;
  }

  async function disconnect(accountId: string) {
    if(busy||!window.confirm("Disconnect this account from ARSTARCOM?"))return;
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

  const connectAccounts=accounts.map(a=>({id:a.id,brand_id:brandId,platform:a.platform,account_name:a.accountName,username:a.username,status:a.status,token_expires_at:a.tokenExpiresAt,analytics_status:a.analyticsStatus,analytics_message:a.analyticsMessage}));
  function tokenExpiryHint(iso: string | null | undefined): string | null {
    if (!iso) return null;
    const ms = Date.parse(iso);
    if (!Number.isFinite(ms)) return null;
    const days = Math.ceil((ms - nowMs) / 86_400_000);
    if (days <= 0) return "Token expired — reconnect";
    if (days <= 7) return `Token expires in ${days}d`;
    return null;
  }
  const visibleAccounts = accounts.filter((account) => {
    if (accountFilter === "connected") return account.status === "connected" && account.analyticsStatus !== "permission_required" && account.analyticsStatus !== "error";
    if (accountFilter === "attention") return account.status !== "connected" || account.analyticsStatus === "permission_required" || account.analyticsStatus === "error";
    return true;
  });
  const attentionCount = accounts.filter((account) => account.status !== "connected" || account.analyticsStatus === "permission_required" || account.analyticsStatus === "error").length;

  return (
    <main className="bm-brand-detail-page ar-social-center">
      <header className="ar-directory-heading"><div><h1>Your connected accounts</h1><p className="ar-social-subtitle">{brandName}</p></div>{firstSetup&&<Link className="ar-connect-action" href="/dashboard">Finish setup</Link>}</header>
      <SocialAccountsControl connectOnly brands={[{id:brandId,name:brandName}]} activeBrandId={brandId} accounts={connectAccounts} instagramDirectReady={instagramDirectReady} linkedInPagesReady={linkedInPagesReady} providerCapabilities={providerCapabilities} initialPlatform={initialPlatform} returnTo={returnTo}/>
      {message && <div role="status" className="ar-social-feedback">{message}</div>}
      {error && <div role="alert" className="ar-social-feedback ar-social-feedback-error">{error}</div>}

      {candidates.length > 0 && (
        <section className="mt-6 rounded-[24px] border border-violet-300/15 bg-violet-400/[0.04] p-5 shadow-[0_20px_60px_rgba(0,0,0,.13)]">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <h2 className="font-semibold text-white/90">Choose accounts</h2>
              <p className="mt-2 text-sm leading-6 text-white/35">Select the authorized accounts you want ARSTARCOM to manage.</p>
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

      {blueskyOpen&&<section className="ar-social-panel"><label className="text-xs">Bluesky handle<input value={blueskyIdentifier} onChange={e=>setBlueskyIdentifier(e.target.value)} placeholder="yourname.bsky.social" className="block rounded border p-2"/></label><button disabled={!blueskyIdentifier.trim()} onClick={connectBluesky}>Continue</button><button onClick={()=>setBlueskyOpen(false)}>Cancel</button></section>}
      <section className="ar-social-panel"><h2>Account status ({accounts.filter(a=>a.status==="connected").length} connected)</h2><p className="ar-phase4-context">Manage publishing and analytics access separately. Select a network above to add another account.</p>
        {accounts.length > 0 && (
          <div className="mb-3 flex flex-wrap gap-2" role="group" aria-label="Filter connected accounts">
            {([
              { key: "all", label: `All (${accounts.length})` },
              { key: "attention", label: `Needs attention (${attentionCount})` },
              { key: "connected", label: `Healthy (${accounts.length - attentionCount})` },
            ] as const).map((item) => (
              <button
                key={item.key}
                type="button"
                aria-pressed={accountFilter === item.key}
                onClick={() => setAccountFilter(item.key)}
                className="inline-flex min-h-9 items-center rounded-md border px-3 py-1.5 text-xs font-semibold"
                style={
                  accountFilter === item.key
                    ? { background: "var(--ar-ui-action)", borderColor: "var(--ar-ui-action)", color: "#FFFFFF" }
                    : { background: "var(--ar-ui-panel)", borderColor: "var(--ar-ui-line)", color: "var(--ar-ui-ink)" }
                }
              >
                {item.label}
              </button>
            ))}
          </div>
        )}
        {loading?<p role="status">Loading…</p>:accounts.length===0?<p>No linked accounts.</p>:visibleAccounts.length===0?<p>No accounts match this filter. <button type="button" className="inline-flex min-h-9 items-center px-2 underline" onClick={() => setAccountFilter("all")}>Show all</button></p>:<div className="ar-social-account-list">{visibleAccounts.map(account=><article className="ar-social-account-row" key={account.id} data-platform={account.platform}>
        <span className="ar-social-logo" data-platform={account.platform}><SocialPlatformIcon platform={account.platform} size={24}/></span>
        <div className="ar-social-name"><strong>{account.accountName??account.username??account.providerAccountId}</strong><small>{account.platform==="google_business"?"Google Business Profile":account.platform}{providerCapabilities?.[account.platform]?` · ${providerCapabilities[account.platform].status}`:""}</small></div>
        <span className="ar-social-state" data-state={account.status}>{account.status}</span>
        {tokenExpiryHint(account.tokenExpiresAt)&&<span className="rounded bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900">{tokenExpiryHint(account.tokenExpiresAt)}</span>}
        <span className="ar-social-state" data-state={account.analyticsStatus}>{analyticsStateLabel(account.analyticsStatus)}</span>
        <div className="ar-social-actions"><button type="button" disabled={checking!==null||busy!==null} onClick={()=>void checkConnection(account.id)} title="Check connection" aria-label="Check connection"><AppIcon name="refresh-cw" size={14}/>Check</button>{account.status!=="connected"&&<button type="button" onClick={()=>account.platform==="instagram"||account.platform==="facebook"?connect("facebook",account.id):reconnect(account)} title="Reconnect" aria-label="Reconnect"><AppIcon name="plus" size={14}/>Reconnect</button>}<button type="button" disabled={busy!==null||checking!==null} onClick={()=>void disconnect(account.id)} title="Disconnect account" aria-label="Disconnect account"><AppIcon name="unlink" size={14}/>Disconnect</button></div>
        {(account.lastError||account.analyticsMessage||account.analyticsStatus==="permission_required")&&<details className="ar-social-details"><summary>Connection details</summary>{account.analyticsStatus==="permission_required"&&<p>Additional provider permission is required for analytics.</p>}{account.analyticsMessage&&<p>{account.analyticsMessage}</p>}{account.lastError&&<p>{account.lastError}</p>}</details>}
        {account.platform==="pinterest"&&account.status==="connected"&&<div className="ar-social-details"><PinterestBoardPicker brandId={brandId} accountId={account.id}/></div>}
        </article>)}</div>}
      </section>
    </main>
  );
}
