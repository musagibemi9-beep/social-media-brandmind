"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import SocialPlatformIcon from "@/components/social-platform-icon";

type Brand = { id: string; name: string };
type Account = {
  id: string;
  brand_id: string;
  platform: string;
  account_name: string | null;
  username: string | null;
  status: string;
  token_expires_at: string | null;
};

const networks = [
  { id: "facebook", name: "Facebook", mark: "f", category: "Meta", live: true },
  { id: "instagram", name: "Instagram", mark: "◎", category: "Meta", live: true },
  { id: "linkedin", name: "LinkedIn", mark: "in", category: "Professional", live: true },
  { id: "tiktok", name: "TikTok", mark: "♪", category: "Video", live: true },
  { id: "x", name: "X", mark: "𝕏", category: "Conversation", live: true },
  { id: "pinterest", name: "Pinterest", mark: "P", category: "Discovery", live: false },
  { id: "bluesky", name: "Bluesky", mark: "✦", category: "Conversation", live: false },
  { id: "threads", name: "Threads", mark: "@", category: "Conversation", live: false },
  { id: "youtube", name: "YouTube", mark: "▶", category: "Video", live: false },
  { id: "reddit", name: "Reddit", mark: "r/", category: "Community", live: false },
  { id: "snapchat", name: "Snapchat", mark: "⌁", category: "Video", live: false },
] as const;

function label(platform: string) {
  return platform === "x" ? "X" : platform.charAt(0).toUpperCase() + platform.slice(1);
}

function tone(platform: string) {
  if (platform === "instagram") return "from-fuchsia-300/20 to-orange-300/10 border-fuchsia-200/15";
  if (platform === "facebook") return "from-blue-300/20 to-cyan-300/10 border-blue-200/15";
  if (platform === "linkedin") return "from-sky-300/20 to-blue-300/10 border-sky-200/15";
  return "from-white/10 to-white/[0.03] border-white/10";
}

export default function SocialAccountsControl({
  brands,
  accounts,
}: {
  brands: Brand[];
  accounts: Account[];
}) {
  const [query, setQuery] = useState("");
  const [pickerOpen, setPickerOpen] = useState(false);
  const [selectedPlatform, setSelectedPlatform] = useState<string | null>(null);
  const [selectedBrand, setSelectedBrand] = useState(brands[0]?.id ?? "");

  const connected = useMemo(() => new Set(accounts.map((account) => account.platform)), [accounts]);
  const filtered = networks.filter((network) =>
    [network.name, network.category].some((value) => value.toLowerCase().includes(query.toLowerCase().trim())),
  );

  function openConnect(platform: string) {
    setSelectedPlatform(platform);
    setSelectedBrand(brands[0]?.id ?? "");
  }

  function continueConnect() {
    if (!selectedPlatform || !selectedBrand) return;
    window.location.href = `/api/social/oauth/${selectedPlatform}/start?brandId=${encodeURIComponent(selectedBrand)}`;
  }

  return (
    <>
      <section className="mt-6 overflow-hidden rounded-[26px] border border-white/[0.08] bg-white/[0.025] shadow-[0_22px_70px_rgba(0,0,0,.16)]">
        <div className="flex flex-col justify-between gap-4 border-b border-white/[0.07] px-5 py-5 sm:flex-row sm:items-center sm:px-6">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/30">Workspace channels</p>
            <h2 className="mt-1 text-xl font-semibold tracking-[-0.025em]">Connected accounts</h2>
          </div>
          <div className="flex items-center gap-2">
            <span className="rounded-full border border-white/10 bg-white/[0.06] px-3 py-1.5 text-xs font-bold text-white/65">{accounts.length} connected</span>
            <button type="button" onClick={() => setPickerOpen(true)} className="rounded-xl bg-white px-4 py-2.5 text-xs font-bold text-zinc-950 shadow-[0_8px_28px_rgba(255,255,255,.08)] hover:-translate-y-0.5">
              + Add social account
            </button>
          </div>
        </div>

        <div className="divide-y divide-white/[0.06]">
          {!accounts.length ? (
            <div className="p-6 sm:p-8">
              <div className="relative overflow-hidden rounded-[22px] border border-dashed border-white/10 bg-[linear-gradient(135deg,rgba(124,58,237,.07),rgba(255,255,255,.02))] p-9 text-center">
                <div className="absolute -right-12 -top-12 h-32 w-32 rounded-full bg-violet-400/10 blur-3xl" />
                <div className="relative mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.06] text-xl text-white">+</div>
                <p className="relative mt-4 font-semibold">No social accounts connected</p>
                <p className="relative mx-auto mt-1 max-w-md text-sm leading-6 text-white/35">Add a network once its BrandMind integration is available. Connected destinations will appear in Create and Calendar.</p>
                <button type="button" onClick={() => setPickerOpen(true)} className="relative mt-5 inline-flex rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-zinc-950 hover:-translate-y-0.5">Add a social account</button>
              </div>
            </div>
          ) : accounts.map((account) => (
            <div key={account.id} className="group flex flex-col justify-between gap-5 px-5 py-5 transition hover:bg-white/[0.025] sm:flex-row sm:items-center sm:px-6">
              <div className="flex min-w-0 items-center gap-4">
                <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border bg-gradient-to-br text-sm font-black text-white ${tone(account.platform)}`}>
                  {networks.find((network) => network.id === account.platform)?.mark ?? "•"}
                </div>
                <div className="min-w-0">
                  <p className="truncate font-semibold text-white/90">{account.account_name || account.username || "Connected account"}</p>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-white/35">
                    <span>{label(account.platform)}</span>
                    <span>·</span>
                    <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-200/75"><span className="h-1.5 w-1.5 rounded-full bg-emerald-300" />{account.status}</span>
                  </div>
                </div>
              </div>
              <Link href={`/dashboard/brands/${account.brand_id}/social-accounts`} className="inline-flex items-center justify-center rounded-xl border border-white/[0.09] bg-white/[0.025] px-4 py-2.5 text-xs font-semibold text-white/60 hover:border-white/[0.16] hover:bg-white/[0.07] hover:text-white">
                Manage <span className="ml-2">→</span>
              </Link>
            </div>
          ))}
        </div>
      </section>

      <section className="mt-8">
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/30">Network directory</p>
            <h2 className="mt-1 text-xl font-semibold tracking-[-0.025em]">Add a social account</h2>
          </div>
          <span className="text-xs font-semibold text-white/25">{networks.length} networks</span>
        </div>
        <div className="mt-4 rounded-[22px] border border-white/[0.08] bg-white/[0.02] p-4">
          <div className="relative">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-white/30">⌕</span>
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search any social network…" className="w-full rounded-xl border border-white/10 bg-black/10 py-3 pl-9 pr-4 text-sm text-white outline-none placeholder:text-white/25 focus:border-violet-300/40" />
          </div>
          <div className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {filtered.map((network) => {
              const isConnected = connected.has(network.id);
              return (
                <div key={network.id} className="flex items-center gap-3 rounded-2xl border border-white/[0.07] bg-white/[0.025] p-3 transition hover:border-white/[0.14] hover:bg-white/[0.045]">
                  <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border bg-gradient-to-br ${tone(network.id)} text-xs font-black text-white`}><SocialPlatformIcon platform={network.id} size={21} /></div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-white/85">{network.name}</p>
                    <p className="text-[10px] text-white/30">{network.category}</p>
                  </div>
                  {isConnected ? (
                    <span className="rounded-lg border border-emerald-300/15 bg-emerald-300/[0.06] px-2.5 py-1.5 text-[10px] font-bold text-emerald-200">Connected</span>
                  ) : network.live ? (
                    <button type="button" onClick={() => openConnect(network.id)} className="rounded-lg border border-violet-300/20 bg-violet-300/[0.08] px-2.5 py-1.5 text-[10px] font-bold text-violet-100 hover:bg-violet-300/[0.14]">Connect</button>
                  ) : (
                    <span className="rounded-lg border border-white/10 px-2.5 py-1.5 text-[10px] font-bold text-white/30">Coming soon</span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {pickerOpen && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
          <button aria-label="Close add social account dialog" className="absolute inset-0 bg-slate-950/35 backdrop-blur-md" onClick={() => setPickerOpen(false)} />
          <div role="dialog" aria-modal="true" aria-labelledby="add-social-title" className="relative w-full max-w-2xl rounded-[26px] border border-violet-100 bg-white p-5 text-[#272541] shadow-[0_30px_100px_rgba(20,16,60,.24)] sm:p-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-violet-600">Connect destination</p>
                <h3 id="add-social-title" className="mt-1 text-xl font-semibold text-[#25213f]">Choose a social network</h3>
                <p className="mt-2 text-sm text-[#77768f]">Choose a channel to connect.</p>
              </div>
              <button type="button" onClick={() => setPickerOpen(false)} className="rounded-xl border border-violet-100 px-3 py-2 text-[#77768f] hover:bg-violet-50">×</button>
            </div>
            <div className="mt-5 grid gap-2 sm:grid-cols-2">
              {filtered.map((network) => (
                <button key={network.id} type="button" disabled={!network.live || connected.has(network.id)} onClick={() => openConnect(network.id)} className="flex items-center gap-3 rounded-xl border border-violet-100 bg-white p-3 text-left transition hover:border-violet-300 hover:shadow-sm disabled:cursor-not-allowed disabled:opacity-45">
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-violet-100 bg-violet-50 text-violet-700"><SocialPlatformIcon platform={network.id} size={20} /></span>
                  <span className="flex-1"><span className="block text-sm font-semibold text-[#25213f]">{network.name}</span><span className="block text-[10px] text-[#85849c]">{connected.has(network.id) ? "Already connected" : network.live ? "API connection available" : "Integration not enabled yet"}</span></span>
                  <span className="text-xs text-white/35">{connected.has(network.id) ? "✓" : network.live ? "Connect →" : "Soon"}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {selectedPlatform && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center p-4">
          <button aria-label="Close connection setup" className="absolute inset-0 bg-black/70 backdrop-blur-md" onClick={() => setSelectedPlatform(null)} />
          <div role="dialog" aria-modal="true" className="relative w-full max-w-md rounded-[24px] border border-white/10 bg-[#0c0e13] p-6 shadow-[0_30px_100px_rgba(0,0,0,.45)]">
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-violet-200/60">Connection context</p>
            <h3 className="mt-2 text-xl font-semibold">Connect {label(selectedPlatform)}</h3>
            <p className="mt-2 text-sm leading-6 text-white/35">Choose the Brand Intelligence context used for this social destination. It does not change the workspace-level account view.</p>
            <label className="mt-5 block text-xs font-semibold text-white/60">Brand Intelligence context</label>
            <select value={selectedBrand} onChange={(event) => setSelectedBrand(event.target.value)} className="mt-2 w-full rounded-xl border border-white/10 bg-white/[0.04] px-3 py-3 text-sm text-white outline-none focus:border-violet-300/40">
              {brands.map((brand) => <option key={brand.id} value={brand.id} className="bg-[#11131a] text-white">{brand.name}</option>)}
            </select>
            <div className="mt-6 flex justify-end gap-2">
              <button type="button" onClick={() => setSelectedPlatform(null)} className="rounded-xl border border-white/10 px-4 py-2.5 text-sm font-semibold text-white/55 hover:text-white">Cancel</button>
              <button type="button" disabled={!selectedBrand} onClick={continueConnect} className="rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-zinc-950 disabled:opacity-40">Continue to {label(selectedPlatform)}</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
