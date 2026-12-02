"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import AppIcon from "@/components/app-icon";
import SocialPlatformIcon from "@/components/social-platform-icon";
import ProviderIdentityCheck from "./provider-identity-check";
import { connectorDisclosure } from "@/lib/social/platforms-catalog";
import { buildProviderCapabilityMap, capabilityBadgeText, type ProviderCapability } from "@/lib/social/provider-capabilities";

type Brand = { id: string; name: string };
type Account = {
  id: string;
  brand_id: string;
  platform: string;
  account_name: string | null;
  username: string | null;
  status: string;
  token_expires_at: string | null;
  analytics_status: string;
  analytics_message: string | null;
};

const networks = [
  { id: "facebook", name: "Facebook", mark: "f", category: "Meta", live: true },
  { id: "instagram", name: "Instagram", mark: "◎", category: "Meta", live: true },
  { id: "linkedin", name: "LinkedIn", mark: "in", category: "Professional", live: true },
  { id: "tiktok", name: "TikTok", mark: "♪", category: "Video", live: true },
  { id: "x", name: "X", mark: "𝕏", category: "Conversation", live: true },
  { id: "pinterest", name: "Pinterest", mark: "P", category: "Discovery", live: true },
  { id: "bluesky", name: "Bluesky", mark: "✦", category: "Conversation", live: true },
  { id: "threads", name: "Threads", mark: "@", category: "Conversation", live: true },
  { id: "youtube", name: "YouTube", mark: "▶", category: "Video", live: true },
  { id: "whatsapp_business", name: "WhatsApp Business", mark: "WA", category: "Messaging & CRM", live: true },
  { id: "reddit", name: "Reddit", mark: "r/", category: "Community", live: false },
  { id: "snapchat", name: "Snapchat", mark: "⌁", category: "Video", live: false },
  { id: "mastodon", name: "Mastodon", mark: "M", category: "Conversation", live: false },
  { id: "telegram", name: "Telegram Channels", mark: "T", category: "Messaging", live: false },
  { id: "google_business", name: "Google Business Profile", mark: "G", category: "Business", live: true },
] as const;

function label(platform: string) {
  return platform === "x" ? "X" : platform === "whatsapp_business" ? "WhatsApp Business" : platform === "google_business" ? "Google Business Profile" : platform.charAt(0).toUpperCase() + platform.slice(1);
}

function tone(platform: string) {
  if (platform === "instagram") return "from-fuchsia-300/20 to-orange-300/10 border-fuchsia-200/15";
  if (platform === "facebook") return "from-blue-300/20 to-cyan-300/10 border-blue-200/15";
  if (platform === "linkedin") return "from-sky-300/20 to-blue-300/10 border-sky-200/15";
  return "from-white/10 to-white/[0.03] border-white/10";
}

function statusTone(status: string) {
  if (status === "connected") return { text: "text-emerald-200/80", dot: "bg-emerald-300", border: "border-white/[0.08]" };
  if (status === "expired" || status === "revoked" || status === "error") return { text: "text-rose-200/90", dot: "bg-rose-300", border: "border-rose-300/20" };
  return { text: "text-amber-200/85", dot: "bg-amber-300", border: "border-amber-300/15" };
}

function statusLabel(status: string) {
  return status ? status.charAt(0).toUpperCase() + status.slice(1) : "Unknown";
}

function analyticsLabel(status: string) {
  if (status === "ready") return "Analytics ready";
  if (status === "permission_required") return "Analytics access needed";
  if (status === "unsupported") return "No analytics";
  if (status === "error") return "Analytics error";
  return "Analytics unchecked";
}

function analyticsTone(status: string) {
  if (status === "ready") return "text-emerald-200/75";
  if (status === "permission_required") return "text-amber-200/85";
  if (status === "error") return "text-rose-200/80";
  return "text-white/35";
}

export default function SocialAccountsControl({
  brands,
  accounts,
  activeBrandId,
  instagramDirectReady,
  linkedInPagesReady,
  connectOnly=false,
  providerCapabilities,
  initialPlatform,
  returnTo,
}: {
  instagramDirectReady: boolean;
  linkedInPagesReady: boolean;
  connectOnly?:boolean;
  brands: Brand[];
  accounts: Account[];
  activeBrandId: string;
  providerCapabilities?: Record<string, ProviderCapability>;
  initialPlatform?: string;
  returnTo?: string;
}) {
  const capMap = useMemo(() => providerCapabilities ?? buildProviderCapabilityMap(), [providerCapabilities]);
  const [query, setQuery] = useState("");
  const [pickerOpen, setPickerOpen] = useState(false);
  const [accountFilter, setAccountFilter] = useState<"all" | "connected" | "attention">("all");
  const [selectedPlatform, setSelectedPlatform] = useState<string | null>(null);
  const [selectedBrand, setSelectedBrand] = useState(activeBrandId);
  const [blueskyHandle, setBlueskyHandle] = useState("");
  const [integrationNotice,setIntegrationNotice]=useState("");
  const [requestingPlatform,setRequestingPlatform]=useState<string|null>(null);
  const [pinterestSetup,setPinterestSetup]=useState<{
    configured:boolean; publishingEnabled:boolean; callbackUrl:string;
  }|null>(null);
  const [pinterestSetupLoading,setPinterestSetupLoading]=useState(false);
  const [pinterestSetupError,setPinterestSetupError]=useState("");
  const [youtubeSetup,setYoutubeSetup]=useState<{
    configured:boolean; publishingEnabled:boolean; callbackUrl:string;
  }|null>(null);
  const [youtubeSetupLoading,setYoutubeSetupLoading]=useState(false);
  const [youtubeSetupError,setYoutubeSetupError]=useState("");
  const [googleBusinessSetup,setGoogleBusinessSetup]=useState<{configured:boolean;callbackUrl:string}|null>(null);
  const [googleBusinessSetupLoading,setGoogleBusinessSetupLoading]=useState(false);
  const [googleBusinessSetupError,setGoogleBusinessSetupError]=useState("");
  const [copiedCallback,setCopiedCallback]=useState(false);

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams(window.location.search);
    if (params.get("setup") !== "pinterest") return;
    const nextBrand = params.get("brandId") || activeBrandId;
    queueMicrotask(() => {
      if (!active) return;
      setSelectedPlatform("pinterest");
      setSelectedBrand(nextBrand);
    });
    params.delete("setup");
    window.history.replaceState({}, "", window.location.pathname + "?" + params.toString());
    return () => { active = false; };
  }, [activeBrandId]);

  useEffect(() => {
    if (!initialPlatform) return;
    queueMicrotask(() => {
      setSelectedPlatform(initialPlatform);
      setSelectedBrand(activeBrandId);
    });
  }, [initialPlatform, activeBrandId]);

  useEffect(() => {
    if (selectedPlatform !== "pinterest") return;
    let cancelled = false;
    void Promise.resolve()
      .then(async () => {
        if (cancelled) return;
        setPinterestSetupLoading(true);
        setPinterestSetupError("");
        const response = await fetch("/api/social/pinterest/setup", {cache:"no-store"});
        const result = await response.json();
        if (!response.ok || typeof result.configured !== "boolean" ||
            typeof result.callbackUrl !== "string") throw new Error(result.error || "Setup unavailable.");
        if (!cancelled) setPinterestSetup({
          configured: result.configured,
          publishingEnabled: Boolean(result.publishingEnabled),
          callbackUrl: result.callbackUrl,
        });
      })
      .catch(error => { if (!cancelled) {
        setPinterestSetup(null);
        setPinterestSetupError(error instanceof Error ? error.message : "Setup unavailable.");
      }})
      .finally(() => { if (!cancelled) setPinterestSetupLoading(false); });
    return () => {cancelled = true;};
  }, [selectedPlatform]);

  async function refreshYouTubeSetup() {
    setYoutubeSetupLoading(true);
    setYoutubeSetupError("");
    try {
      const response = await fetch("/api/social/youtube/setup", { cache: "no-store" });
      const result = await response.json();
      if (!response.ok || typeof result.configured !== "boolean" ||
          typeof result.callbackUrl !== "string") {
        throw new Error(result.error || "YouTube setup status could not be checked.");
      }
      setYoutubeSetup({
        configured: result.configured,
        publishingEnabled: Boolean(result.publishingEnabled),
        callbackUrl: result.callbackUrl,
      });
    } catch(error) {
      setYoutubeSetup(null);
      setYoutubeSetupError(error instanceof Error ? error.message : "YouTube setup check failed.");
    } finally { setYoutubeSetupLoading(false); }
  }

  useEffect(() => {
    if (selectedPlatform !== "youtube") return;
    let cancelled = false;
    void Promise.resolve()
      .then(async () => {
        if (cancelled) return;
        setYoutubeSetupLoading(true);
        setYoutubeSetupError("");
        const response = await fetch("/api/social/youtube/setup", { cache: "no-store" });
        const result = await response.json();
        if (!response.ok || typeof result.configured !== "boolean" ||
            typeof result.callbackUrl !== "string") {
          throw new Error(result.error || "YouTube setup status could not be checked.");
        }
        if (!cancelled) {
          setYoutubeSetup({
            configured: result.configured,
            publishingEnabled: Boolean(result.publishingEnabled),
            callbackUrl: result.callbackUrl,
          });
        }
      })
      .catch((error) => {
        if (!cancelled) {
          setYoutubeSetup(null);
          setYoutubeSetupError(error instanceof Error ? error.message : "YouTube setup check failed.");
        }
      })
      .finally(() => { if (!cancelled) setYoutubeSetupLoading(false); });
    return () => { cancelled = true; };
  }, [selectedPlatform]);

  useEffect(() => {
    if(selectedPlatform!=="google_business")return;
    let cancelled=false;
    void Promise.resolve()
      .then(async ()=>{
        if(cancelled)return;
        setGoogleBusinessSetupLoading(true);
        setGoogleBusinessSetupError("");
        const response=await fetch("/api/social/google-business/setup",{cache:"no-store"});
        const data=await response.json();
        if(!response.ok||typeof data.configured!=="boolean"||typeof data.callbackUrl!=="string")throw new Error("Google Business setup could not be checked.");
        if(!cancelled)setGoogleBusinessSetup({configured:data.configured,callbackUrl:data.callbackUrl});
      })
      .catch(error=>{if(!cancelled){setGoogleBusinessSetup(null);setGoogleBusinessSetupError(error instanceof Error?error.message:"Setup unavailable.");}})
      .finally(()=>{if(!cancelled)setGoogleBusinessSetupLoading(false);});
    return ()=>{cancelled=true;};
  },[selectedPlatform]);

  async function copyYouTubeCallback() {
    if (!youtubeSetup?.callbackUrl) return;
    try {
      await navigator.clipboard.writeText(youtubeSetup.callbackUrl);
      setCopiedCallback(true);
    } catch {
      setCopiedCallback(false);
      setYoutubeSetupError("Copy unavailable. Select the callback address and copy it manually.");
    }
  }

  const platformPresence = useMemo(() => new Set(accounts.map((account) => account.platform)), [accounts]);
  const connectedThreads = accounts.filter(
    (account) => selectedPlatform === "threads" && account.platform === "threads" &&
      account.brand_id === selectedBrand && account.status === "connected",
  );
  const activeBrandName = brands.find((brand) => brand.id === activeBrandId)?.name ?? "Selected brand";
  const healthyCount = accounts.filter((account) => account.status === "connected").length;
  const attentionCount = accounts.length - healthyCount;
  const visibleAccountCards = accounts.filter((account) =>
    accountFilter === "all" || (accountFilter === "connected" ? account.status === "connected" : account.status !== "connected"),
  );
  const quickConnectNetworks = networks.filter((network) => network.live).slice(0, 11);
  const filtered = networks.filter((network) =>
    [network.name, network.category].some((value) => value.toLowerCase().includes(query.toLowerCase().trim())),
  );

  function openConnect(platform: string) {
    if(platform==="whatsapp_business"){
      if(!activeBrandId){setIntegrationNotice("Choose a brand before connecting WhatsApp Business.");return;}
      window.location.assign(`/dashboard/crm/whatsapp?brand=${encodeURIComponent(activeBrandId)}`);
      return;
    }
    setSelectedPlatform(platform);
    setSelectedBrand(activeBrandId);
    setBlueskyHandle("");
    setCopiedCallback(false);
  }

  async function requestInterest(platform:string){
    if(requestingPlatform)return;
    if(!activeBrandId){setIntegrationNotice("Choose or create a brand first.");return;}
    setRequestingPlatform(platform);setIntegrationNotice("");
    try{
      const response=await fetch("/api/social/integrations/request",{
        method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({brandId:activeBrandId,platform}),
      });
      const result=await response.json().catch(()=>({}));
      if(!response.ok)throw new Error(result.error||"Unable to record integration request.");
      setIntegrationNotice((platform==="whatsapp_business"?"WhatsApp Business":platform)+" added to the integration requests. This does not connect an account yet.");
    }catch(error){setIntegrationNotice(error instanceof Error?error.message:"Request failed.")}
    finally{setRequestingPlatform(null);}
  }

  function continueConnect() {
    if (!selectedPlatform || !selectedBrand) return;
    const returnParam = returnTo ? `&returnTo=${encodeURIComponent(returnTo)}` : "";
    if (returnTo) {
      document.cookie = `arstar_oauth_return_to=${encodeURIComponent(returnTo)}; path=/; max-age=600; SameSite=Lax`;
    }
    if(selectedPlatform==="whatsapp_business"){
      window.location.href=`/dashboard/crm/whatsapp?brand=${encodeURIComponent(selectedBrand)}${returnParam}`;
      return;
    }
    if (selectedPlatform === "youtube" && !youtubeSetup?.configured) return;
    if (selectedPlatform === "google_business" && !googleBusinessSetup?.configured) return;
    if (selectedPlatform === "pinterest" && !pinterestSetup?.configured) return;
    if (selectedPlatform === "bluesky") {
      const handle = blueskyHandle.trim().replace(/^@+/, "");
      if (!handle) return;
      window.location.href = `/api/social/oauth/bluesky/start?brandId=${encodeURIComponent(selectedBrand)}&handle=${encodeURIComponent(handle)}${returnParam}`;
      return;
    }
    window.location.href = `/api/social/oauth/${selectedPlatform}/start?brandId=${encodeURIComponent(selectedBrand)}${returnParam}`;
  }

  return (
    <>
      <section className="bm-channel-launchpad ar-connect-social-launchpad" aria-label="Connect social networks">
        <div className="bm-channel-launchpad-heading">
          <div><h2>Connect social media</h2></div>
          <button type="button" onClick={() => setPickerOpen(true)} className="bm-launchpad-browse">All networks</button>
        </div>
        <div className="bm-connect-platform-grid">
          {quickConnectNetworks.map((network) => (
            <button key={network.id} type="button" onClick={() => openConnect(network.id)}
              className="bm-connect-platform-button" data-platform={network.id}
              aria-label={`Connect ${network.name} to ${activeBrandName}`} title={`Connect ${network.name}`}>
              <span className="bm-connect-platform-mark"><SocialPlatformIcon platform={network.id} size={30} /></span>
              <small>Connect</small>
            </button>
          ))}
        </div>
      </section>
      {!connectOnly&&<>
      <section className="mt-6 overflow-hidden rounded-[26px] border border-white/[0.08] bg-white/[0.025] shadow-[0_22px_70px_rgba(0,0,0,.16)]">
        <div className="flex flex-col justify-between gap-4 border-b border-white/[0.07] px-5 py-5 sm:flex-row sm:items-center sm:px-6">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/30">{activeBrandName} channels</p>
            <h2 className="mt-1 text-xl font-semibold tracking-[-0.025em]">Connected</h2>
          </div>
          <div className="flex items-center gap-2">
            {brands.length > 1 && <label className="flex items-center gap-2 text-xs text-white/60">Brand
              <select value={activeBrandId} onChange={(event) => { window.location.href = `/dashboard/social-accounts?brandId=${encodeURIComponent(event.target.value)}`; }} className="max-w-[170px] rounded-lg border border-white/10 bg-[#14151d] px-2 py-2 text-white">
                {brands.map((brand) => <option key={brand.id} value={brand.id}>{brand.name}</option>)}
              </select>
            </label>}
            <span className="rounded-full border border-white/10 bg-white/[0.06] px-3 py-1.5 text-xs font-bold text-white/65">{healthyCount} connected{attentionCount ? ` · ${attentionCount} need attention` : ""}</span>
            <button type="button" onClick={() => setPickerOpen(true)} className="rounded-xl bg-white px-4 py-2.5 text-xs font-bold text-zinc-950 shadow-[0_8px_28px_rgba(255,255,255,.08)] hover:-translate-y-0.5">
              + Connect
            </button>
          </div>
        </div>

        <div className="bm-account-filter-bar" role="group" aria-label="Filter linked accounts">
          {([
            { value: "all", text: "All", count: accounts.length },
            { value: "connected", text: "Connected", count: healthyCount },
            { value: "attention", text: "Needs attention", count: attentionCount },
          ] as const).map((option) => <button key={option.value} type="button"
            aria-pressed={accountFilter === option.value} onClick={() => setAccountFilter(option.value)}
            className="bm-account-filter-button">{option.text}<span>{option.count}</span></button>)}
        </div>
        <div className="ar-social-card-grid ar-social-list-v2 grid gap-2 p-3">
          {!accounts.length ? (
            <div className="p-6 sm:p-8">
              <div className="relative overflow-hidden rounded-[22px] border border-dashed border-white/10 bg-[linear-gradient(135deg,rgba(124,58,237,.07),rgba(255,255,255,.02))] p-9 text-center">
                <div className="absolute -right-12 -top-12 h-32 w-32 rounded-full bg-violet-400/10 blur-3xl" />
                <div className="relative mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.06] text-xl text-white">+</div>
                <p className="relative mt-4 font-semibold">No accounts yet</p>
                
                <button type="button" onClick={() => setPickerOpen(true)} className="relative mt-5 inline-flex rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-zinc-950 hover:-translate-y-0.5">Connect account</button>
              </div>
            </div>
          ) : visibleAccountCards.length === 0 ? (
            <div className="bm-filter-empty sm:col-span-2 xl:col-span-3">
              <p>No accounts in this view.</p><button type="button" onClick={() => setAccountFilter("all")}>Show all</button>
            </div>
          ) : visibleAccountCards.map((account) => {
            const state = statusTone(account.status);
            return (
            <article key={account.id} data-platform={account.platform} className={`bm-account-card bm-social-account-tile group rounded-2xl border ${state.border} bg-white/[0.025] p-4 transition hover:border-violet-200/70 hover:bg-white/[0.045] sm:p-5`}>
              <div className="flex min-w-0 items-center gap-4">
                <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border bg-gradient-to-br text-sm font-black text-white ${tone(account.platform)}`}><SocialPlatformIcon platform={account.platform} size={23} /></div>
                <div className="min-w-0">
                  <p className="truncate font-semibold text-white/90">{account.account_name || account.username || "Social account"}</p>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-white/35">
                    <span>{label(account.platform)}</span>
                    <span>·</span>
                    <span className={`inline-flex items-center gap-1.5 font-semibold ${state.text}`}><span className={`h-1.5 w-1.5 rounded-full ${state.dot}`} />{statusLabel(account.status)}</span>
                  </div>
                  {account.status !== "connected" ? <p className="mt-2 text-[11px] leading-4 text-rose-200/75">Reconnect needed</p> : null}
                  <p className={`mt-2 text-[11px] font-semibold ${analyticsTone(account.analytics_status)}`}>
                    {analyticsLabel(account.analytics_status)}
                  </p>
                  {account.analytics_status === "permission_required" ? (
                    <p className="mt-1 text-[11px] leading-4 text-amber-100/70">Enable analytics access in your provider settings.</p>
                  ) : account.analytics_status === "unsupported" && account.analytics_message ? (
                    <p className="mt-1 text-[11px] leading-4 text-white/40">
                      {account.analytics_message}
                    </p>
                  ) : null}
                </div>
              </div>
              <ProviderIdentityCheck accountId={account.id}/>
              <Link href={`/dashboard/brands/${account.brand_id}/social-accounts`} className="ar-social-manage mt-2 inline-flex items-center justify-center rounded-lg border px-3 py-1.5 text-xs font-semibold" title="Manage account" aria-label="Manage account">
                <AppIcon name="users" size={17}/>
              </Link>
            </article>
          )})}
        </div>
      </section>

      </>}
      {pickerOpen && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
          <button aria-label="Close add social account dialog" className="absolute inset-0 bg-slate-950/35 backdrop-blur-md" onClick={() => setPickerOpen(false)} />
          <div role="dialog" aria-modal="true" aria-labelledby="add-social-title" className="bm-connect-network-picker relative max-h-[90dvh] w-full max-w-2xl overflow-y-auto rounded-[26px] border border-violet-100 bg-white p-5 text-[#272541] shadow-[0_30px_100px_rgba(20,16,60,.24)] sm:p-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-violet-600">Connect destination</p>
                <h3 id="add-social-title" className="mt-1 text-xl font-semibold text-[#25213f]">Choose a network</h3>
                <p className="mt-2 text-xs text-[#52627e]">Select a network. Authorize access with the provider.</p>{integrationNotice&&<p role="status" className="mt-3 rounded-xl bg-[#FFF3E2] p-3 text-xs font-semibold text-[#1B3764]">{integrationNotice}</p>}
              </div>
              <button type="button" onClick={() => setPickerOpen(false)} className="rounded-xl border border-violet-100 px-3 py-2 text-[#77768f] hover:bg-violet-50">×</button>
            </div>
            <label className="bm-network-search-label">Find a network
              <input type="search" value={query} onChange={(e) => setQuery(e.target.value)}
                placeholder="Search networks" className="bm-network-search-input" />
            </label>
            <div className="mt-5 grid gap-2 sm:grid-cols-2">
              {filtered.map((network) => {
                const cap = capMap[network.id];
                const capSubtitle = network.id === "whatsapp_business"
                  ? "Business authorization · messaging activation pending"
                  : network.id === "youtube"
                    ? "Google OAuth setup · uploads pending"
                    : cap && cap.status !== "live"
                      ? capabilityBadgeText(cap)
                      : platformPresence.has(network.id)
                        ? "Connected · add another"
                        : network.live
                          ? "OAuth ready · provider rules apply"
                          : "Coming soon";
                return (
                <button key={network.id} type="button" disabled={Boolean(requestingPlatform)} onClick={() => network.live ? openConnect(network.id) : void requestInterest(network.id)} className="flex items-center gap-3 rounded-xl border border-[#D8E3ED] bg-white p-3 text-left transition hover:border-[#F39530] hover:shadow-sm disabled:cursor-not-allowed disabled:opacity-45">
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-violet-100 bg-violet-50 text-violet-700"><SocialPlatformIcon platform={network.id} size={20} /></span>
                  <span className="flex-1"><span className="block text-sm font-semibold text-[#25213f]">{network.name}</span><span className="block text-[10px] text-[#85849c]">{capSubtitle}</span></span>
                  <span className="text-xs font-semibold text-[#1B3764]">{network.id === "whatsapp_business" ? "Connect" : network.id === "youtube" ? "Set up" : network.live ? (platformPresence.has(network.id) ? "Add +" : "Connect") : "Request"}</span>
                </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {selectedPlatform && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center p-4">
          <button aria-label="Close connection setup" className="absolute inset-0 bg-black/70 backdrop-blur-md" onClick={() => setSelectedPlatform(null)} />
          <div role="dialog" aria-modal="true" className="bm-connect-context-dialog relative max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-[24px] border border-white/10 bg-[#0c0e13] p-6 shadow-[0_30px_100px_rgba(0,0,0,.45)]">
            
            <h3 className="mt-2 text-xl font-semibold">Connect {label(selectedPlatform)}</h3>
            <p className="mt-2 text-sm text-white/70">Choose your brand, then approve access in the secure provider window. Your password is never entered into ARSTARCOM.</p>
            
            <details className="mt-3 rounded-xl border border-white/10 p-3 text-xs leading-5 text-white/70"><summary className="cursor-pointer font-semibold">How it works</summary><p className="mt-2">{connectorDisclosure(selectedPlatform)} Provider approval may be required before publishing.</p></details>
            {capMap[selectedPlatform] && !capMap[selectedPlatform].publishing && (
              <p role="status" className="mt-3 rounded-xl border border-amber-300/30 bg-amber-300/10 p-3 text-xs leading-5 text-amber-100">
                <strong>{capabilityBadgeText(capMap[selectedPlatform])}:</strong> {capMap[selectedPlatform].note}
              </p>
            )}
            {selectedPlatform === "linkedin" ? (
 <div className="mt-3 rounded-xl border p-3 text-xs"><p className="font-semibold">Personal profile</p><p>Use Connect account below.</p><Link className="mt-2 inline-block font-semibold underline" href={"/dashboard/linkedin-pages?brand="+encodeURIComponent(selectedBrand)}>Company Pages</Link></div>
 ) : null}
 {selectedPlatform === "threads" ? (
              <div className="mt-3 rounded-xl border border-sky-300/25 bg-sky-300/10 p-3 text-xs leading-5 text-white/75">
                <p className="font-semibold text-sky-100">Threads sign-in</p>
                <p className="mt-1">Authorize in your browser. You’ll return here.</p><details className="mt-2"><summary className="cursor-pointer underline">Mobile sign-in help</summary><p className="mt-1">Being signed in to the Threads app may not sign you into your browser.</p></details>
                {connectedThreads.length > 0 ? (
                  <div className="mt-2 rounded-lg border border-emerald-300/20 bg-emerald-300/10 p-2">
                    <p className="font-semibold text-emerald-100">Already connected: {connectedThreads.map((a) => a.account_name || a.username || "Threads").join(", ")}</p>
                    
                    <Link className="mt-1 inline-block font-semibold text-emerald-100 underline" href={`/dashboard/brands/${selectedBrand}/social-accounts`}>Manage Threads</Link>
                  </div>
                ) : null}
              </div>
            ) : null}
            {selectedPlatform === "pinterest" && (
              <details className="mt-4 rounded-xl border border-white/15 bg-white/[0.03] p-3 text-xs text-white/70"><summary className="cursor-pointer font-semibold text-white/90">Platform setup and troubleshooting (ARSTARCOM administrators)</summary>
              <section className="mt-4 space-y-3 rounded-xl border border-white/10 bg-white/[0.03] p-4 text-xs leading-5 text-white/75">
                <h4 className="font-semibold text-white">Pinterest · Connection setup</h4>
                <p>Register a Pinterest developer app and request the required API permissions. Do not paste your App Secret into this chat.</p>
                <a href="https://developers.pinterest.com/" target="_blank" rel="noopener noreferrer" className="font-semibold text-sky-200 underline">Open Pinterest Developers</a>
                <p>Set private server environment variables <code>PINTEREST_APP_ID</code> and <code>PINTEREST_APP_SECRET</code> in Vercel, then deploy.</p>
                <label htmlFor="pinterest-callback-url" className="block font-semibold text-white/80">Authorized callback URL</label>
                <input id="pinterest-callback-url" readOnly
                  onFocus={event => event.currentTarget.select()}
                  value={pinterestSetup?.callbackUrl || "https://social-media-brandmind.vercel.app/api/social/oauth/pinterest/callback"}
                  className="w-full rounded-lg border border-white/15 bg-black/30 px-3 py-2 text-xs text-white" />
                <p role="status" className="font-semibold text-amber-100">
                  {pinterestSetupLoading ? "Checking Pinterest setup…" :
                    pinterestSetup?.configured ? "OAuth credentials configured" : "Pinterest API credentials required"}
                </p>
                {pinterestSetupError ? <p role="alert" className="text-rose-200">{pinterestSetupError}</p> : null}
                <p>After authorization, select a board under the brand&apos;s social accounts. Publishing is
                  {pinterestSetup?.publishingEnabled ? " enabled for controlled provider testing." : " disabled until provider approval and a supervised acceptance test."}
                </p>
              </section>
              </details>
            )}
            {selectedPlatform === "google_business" && (
              <details className="mt-4 rounded-xl border border-white/15 bg-white/[0.03] p-3 text-xs text-white/70"><summary className="cursor-pointer font-semibold text-white/90">Platform setup and troubleshooting (ARSTARCOM administrators)</summary>
              <section className="mt-4 space-y-3 rounded-md border border-white/15 bg-white/[0.035] p-4 text-xs leading-5 text-white/80">
                <h4 className="font-semibold text-white">Google Business Profile</h4>
                <p>Connect a business location you manage. Locations stay assigned to their selected ARSTARCOM brand.</p>
                <ol className="list-inside list-decimal space-y-1.5">
                  <li><a className="text-sky-200 underline" target="_blank" rel="noopener noreferrer" href="https://developers.google.com/my-business/content/basic-setup">Request Google Business Profile API access</a> for your Google Cloud project.</li>
                  <li>Enable the Business Profile Account Management and Business Information APIs once approved.</li>
                  <li>Set up the <a className="text-sky-200 underline" href="https://console.cloud.google.com/auth/overview" target="_blank" rel="noopener noreferrer">Google OAuth consent screen</a> and a Web application OAuth client.</li>
                  <li>In Vercel, securely configure <code>GOOGLE_BUSINESS_CLIENT_ID</code> and <code>GOOGLE_BUSINESS_CLIENT_SECRET</code>, then redeploy.</li>
                </ol>
                <label className="block font-semibold">OAuth redirect URI</label>
                <input readOnly onFocus={event=>event.currentTarget.select()} className="w-full rounded border border-white/20 bg-black/30 px-2 py-2 text-xs" value={googleBusinessSetup?.callbackUrl||"https://social-media-brandmind.vercel.app/api/social/oauth/google_business/callback"} />
                <p role="status">{googleBusinessSetupLoading?"Checking setup…":googleBusinessSetup?.configured?"OAuth credentials configured. API approval is still required.":"Google Business OAuth credentials are not configured yet."}</p>
                {googleBusinessSetupError&&<p role="alert" className="text-red-200">{googleBusinessSetupError}</p>}
                <p>After Google authorization, choose the correct business locations from the account selection screen. Publishing is not yet enabled.</p>
              </section>
              </details>
            )}
            {selectedPlatform === "youtube" && (
              <details className="mt-4 rounded-xl border border-white/15 bg-white/[0.03] p-3 text-xs text-white/70"><summary className="cursor-pointer font-semibold text-white/90">Platform setup and troubleshooting (ARSTARCOM administrators)</summary>
              <section className="bm-youtube-setup mt-4" aria-label="Set up YouTube channel connection">
                <div className="bm-youtube-setup-heading">
                  <span aria-hidden="true">▶</span>
                  <div><h4>YouTube Shorts · Guided setup</h4>
                    <p>Connect a real channel securely through Google. No API key or password is entered here.</p></div>
                </div>
                <ol className="bm-youtube-setup-steps">
                  <li><a href="https://console.cloud.google.com/apis/library/youtube.googleapis.com" target="_blank" rel="noopener noreferrer">Enable YouTube Data API v3 ↗</a> in your Google Cloud project.</li>
                  <li>Configure the <a href="https://console.cloud.google.com/auth/overview" target="_blank" rel="noopener noreferrer">OAuth consent screen ↗</a>, permitted test users and YouTube upload permissions.</li>
                  <li>Create a Web application OAuth client under <a href="https://console.cloud.google.com/apis/credentials" target="_blank" rel="noopener noreferrer">Google Credentials ↗</a> and register the redirect URI below.</li>
                  <li>In Vercel, set <code>YOUTUBE_CLIENT_ID</code> and <code>YOUTUBE_CLIENT_SECRET</code> as private server environment variables, then redeploy.</li>
                  <li>Return here, check setup and authorize your actual channel. The first upload requires a supervised private test.</li>
                </ol>
                <label className="bm-youtube-callback-label" htmlFor="youtube-callback-url">Authorized redirect URI</label>
                <div className="bm-youtube-callback">
                  <input id="youtube-callback-url" readOnly value={youtubeSetup?.callbackUrl || "https://social-media-brandmind.vercel.app/api/social/oauth/youtube/callback"} onFocus={(event) => event.currentTarget.select()} />
                  <button type="button" onClick={() => void copyYouTubeCallback()} disabled={!youtubeSetup?.callbackUrl}>
                    {copiedCallback ? "Copied ✓" : "Copy"}
                  </button>
                </div>
                <div className="bm-youtube-status" role="status">
                  <strong>{youtubeSetupLoading ? "Checking server setup…" :
                    youtubeSetup?.configured ? "OAuth credentials installed ✓" : "Google OAuth setup required"}</strong>
                  <span>{youtubeSetup?.publishingEnabled
                    ? "Private video upload pilot enabled. Public visibility is not verified."
                    : "Video uploads disabled until credentials, review and a test upload are approved."}</span>
                </div>
                {youtubeSetupError && <p className="bm-youtube-setup-error" role="alert">{youtubeSetupError}</p>}
                <div className="bm-youtube-setup-links">
                  <button type="button" onClick={() => void refreshYouTubeSetup()} disabled={youtubeSetupLoading}>
                    {youtubeSetupLoading ? "Checking…" : "↻ Check setup"}
                  </button>
                  <a href="https://support.google.com/youtube/answer/12779649" target="_blank" rel="noopener noreferrer">
                    Shorts requirements ↗
                  </a>
                </div>
                <p className="bm-youtube-privacy-note">
                  YouTube decides Shorts eligibility. Eligible Shorts are square/vertical and up to 3 minutes.
                  ARSTARCOM pilot uploads are private by default, and public publishing is not yet certified.
                </p>
              </section>
              </details>
            )}
            <label className="mt-5 block text-xs font-semibold text-white/70">Brand</label>
            <select value={selectedBrand} onChange={(event) => setSelectedBrand(event.target.value)} className="mt-2 w-full rounded-xl border border-white/10 bg-white/[0.04] px-3 py-3 text-sm text-white outline-none focus:border-violet-300/40">
              {brands.map((brand) => <option key={brand.id} value={brand.id} className="bg-[#11131a] text-white">{brand.name}</option>)}
            </select>
            {selectedPlatform === "bluesky" ? <>
              <label className="mt-4 block text-xs font-semibold text-white/60">Bluesky handle</label>
              <input value={blueskyHandle} onChange={(event) => setBlueskyHandle(event.target.value)} placeholder="yourname.bsky.social" className="mt-2 w-full rounded-xl border border-white/10 bg-white/[0.04] px-3 py-3 text-sm text-white outline-none placeholder:text-white/20 focus:border-violet-300/40" />
            </> : null}
            {((selectedPlatform === "youtube" && !youtubeSetupLoading && !youtubeSetup?.configured) || (selectedPlatform === "google_business" && !googleBusinessSetupLoading && !googleBusinessSetup?.configured) || (selectedPlatform === "pinterest" && !pinterestSetupLoading && !pinterestSetup?.configured)) && <p role="status" className="mt-3 rounded-xl border border-amber-300/30 bg-amber-200/10 p-3 text-xs text-amber-100">This connection is not available yet. ARSTARCOM must finish the provider setup. You do not need to create a developer app or configure callback URLs.</p>}
            {selectedPlatform === "instagram" && !instagramDirectReady && <p>Direct Instagram login is awaiting setup. You can connect a Facebook-linked professional account below.</p>}
            {selectedPlatform === "linkedin" && !linkedInPagesReady && <p>Company Page access is awaiting activation. You can connect your personal profile below.</p>}
            <div className="mt-6 flex flex-wrap justify-end gap-2">
              <button type="button" onClick={() => setSelectedPlatform(null)} className="bm-connect-cancel rounded-xl border border-white/10 px-4 py-2.5 text-sm font-semibold text-white/55 hover:text-white">Cancel</button>
              {selectedBrand && selectedPlatform === "instagram" && instagramDirectReady && <a className="bm-connect-confirm rounded-xl px-4 py-2.5" href={`/api/social/oauth/instagram/start?mode=direct&brandId=${encodeURIComponent(selectedBrand)}`}>Connect with Instagram</a>}
              {selectedBrand && selectedPlatform === "linkedin" && linkedInPagesReady && <a className="bm-connect-confirm rounded-xl px-4 py-2.5" href={`/api/social/oauth/linkedin/start?mode=pages&brandId=${encodeURIComponent(selectedBrand)}`}>Choose a LinkedIn Page</a>}
              <button type="button" disabled={!selectedBrand || (selectedPlatform === "bluesky" && !blueskyHandle.trim()) || (selectedPlatform === "youtube" && !youtubeSetup?.configured) || (selectedPlatform === "google_business" && !googleBusinessSetup?.configured) || (selectedPlatform === "pinterest" && !pinterestSetup?.configured)} onClick={continueConnect} className="bm-connect-confirm rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-zinc-950 disabled:opacity-40">{selectedPlatform === "pinterest" && !pinterestSetup?.configured ? "Connection unavailable" : selectedPlatform === "youtube" && !youtubeSetup?.configured ? "Connection unavailable" : selectedPlatform === "google_business" && !googleBusinessSetup?.configured ? "Connection unavailable" : selectedPlatform === "threads" ? (connectedThreads.length ? "Add another" : "Continue") : selectedPlatform === "instagram" ? "Connect through Facebook" : selectedPlatform === "linkedin" ? "Connect personal profile" : "Connect account"}</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
