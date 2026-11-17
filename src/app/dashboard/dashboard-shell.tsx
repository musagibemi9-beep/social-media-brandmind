"use client";

import Link from "next/link";
import SocialPlatformIcon from "@/components/social-platform-icon";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { resolveAccountScope, visibleSocialAccounts } from "@/lib/social/brand-account-scope";

type Account = {
  id: string;
  brand_id: string;
  platform: string;
  account_name: string | null;
  username: string | null;
};

type Workspace = { id: string; name: string; brandIds: string[]; brands: { id: string; name: string }[] };

type DashboardShellProps = {
  children: React.ReactNode;
  workspaceName: string;
  workspaceId: string;
  workspaces: Workspace[];
  email: string;
  accounts: Account[];
};

const mainNavigation = [
  { label: "Home", href: "/dashboard", icon: "⌂" },
  { label: "Create", href: "/dashboard/content-studio", icon: "✦" },
  { label: "Design Studio", href: "/dashboard/design-studio", icon: "◇" },
  { label: "Calendar", href: "/dashboard/calendar", icon: "◷" },
  { label: "Accounts", href: "/dashboard/social-accounts", icon: "◎" },
  { label: "Analytics", href: "/dashboard/analytics", icon: "◒" },
];
const advancedNavigation = [
  { label: "Ideation Studio", href: "/ideation-studio", icon: "✳", newTab: true },
  { label: "Library", href: "/dashboard/content", icon: "▣" },
  { label: "AI Agents", href: "/dashboard/agents", icon: "✧" },
  { label: "Brands", href: "/dashboard/brands", icon: "◇" },
  { label: "Plans", href: "/dashboard/plans", icon: "◈" },
];

const workspaceNavigation = [
  { label: "Settings", href: "/dashboard/settings", icon: "⚙" },
];

function platformLabel(platform: string) {
  if (platform === "x") return "X";
  return platform.charAt(0).toUpperCase() + platform.slice(1);
}

function platformMark(platform: string) {
  if (platform === "instagram") return "◎";
  if (platform === "facebook") return "f";
  if (platform === "linkedin") return "in";
  if (platform === "tiktok") return "♪";
  if (platform === "x") return "𝕏";
  if (platform === "pinterest") return "P";
  if (platform === "bluesky") return "✦";
  return "•";
}

function navigationCategory(href: string): string {
  if (href === "/dashboard") return "home";
  if (href.startsWith("/dashboard/analytics")) return "analytics";
  if (href.startsWith("/dashboard/calendar")) return "calendar";
  if (href.includes("social-accounts")) return "accounts";
  if (href.includes("design-studio")) return "design";
  if (href.includes("content-studio")) return "create";
  if (href.includes("publishing")) return "publishing";
  if (href.includes("plans")) return "plans";
  if (href.includes("settings")) return "settings";
  if (href.includes("agents")) return "agents";
  if (href.includes("brands")) return "brands";
  if (href.includes("ideation")) return "ideation";
  return "library";
}

function isActive(pathname: string, href: string) {
  if (href === "/dashboard") return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}

export default function DashboardShell({
  children,
  workspaceName,
  workspaceId,
  workspaces,
  email,
  accounts,
}: DashboardShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [switching, setSwitching] = useState(false);
  const [theme, setTheme] = useState<"obsidian" | "pearl">("pearl");
  const [themeOpen, setThemeOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchSelection, setSearchSelection] = useState(0);
  const [switchError, setSwitchError] = useState("");
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const syncWorkspaceRef = useRef<string | null>(null);
  const accountScope = resolveAccountScope(pathname, workspaces, workspaceId);
  const activeBrandId = accountScope.brandId;
  const activeWorkspaceId = accountScope.workspace?.id ?? workspaceId;
  const activeWorkspaceName = accountScope.workspace?.name ?? workspaceName;
  const visibleAccounts = visibleSocialAccounts(accounts, accountScope);
  const accountsUrl = accountScope.accountsHref;
  const contextNavigation = mainNavigation.map((item) =>
    item.label === "Accounts" ? { ...item, href: accountsUrl } : item
  );

  // Keep the containing navigation group discoverable on direct links and
  // after returning from the standalone Ideation Studio.
  useEffect(() => {
    if (advancedNavigation.some(item => isActive(pathname, item.href))) {
      setMoreOpen(true);
    }
  }, [pathname]);

  useEffect(() => {
    const saved = window.localStorage.getItem("brandmind-theme");
    // Restore the two supported design systems. Older experimental palettes
    // migrate to the accessible Studio Light theme rather than broken overrides.
    setTheme(saved === "obsidian" ? "obsidian" : "pearl");
  }, []);

  useEffect(() => {
    document.documentElement.style.background = theme === "pearl" ? "#f4f6fa" : "#08090c";
    window.localStorage.setItem("brandmind-theme", theme);
  }, [theme]);

  // Visiting a brand directly also updates the workspace used by Create, Calendar and Analytics.
  useEffect(() => {
    if (!activeBrandId || !accountScope.workspace || accountScope.workspace.id === workspaceId) {
      syncWorkspaceRef.current = null;
      return;
    }
    const nextId = accountScope.workspace.id;
    if (syncWorkspaceRef.current === nextId) return;
    syncWorkspaceRef.current = nextId;
    void fetch("/api/workspace/switch", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ workspaceId: nextId }),
    }).then((response) => {
      if (!response.ok) throw new Error("Unable to select the current brand workspace.");
      router.refresh();
    }).catch(() => { syncWorkspaceRef.current = null; });
  }, [activeBrandId, accountScope.workspace?.id, workspaceId, router]);

  function selectTheme(nextTheme: typeof theme) {
    setTheme(nextTheme);
    setThemeOpen(false);
  }

  async function switchWorkspace(nextId: string) {
    if (!nextId || nextId === activeWorkspaceId || switching) return;
    setSwitchError("");
    setSwitching(true);
    try {
      const response = await fetch("/api/workspace/switch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ workspaceId: nextId }),
      });
      if (!response.ok) throw new Error("Could not switch workspace. Try again.");
      setMobileOpen(false);
      setSearchOpen(false);
      router.push("/dashboard");
      router.refresh();
    } catch (error) {
      setSwitchError(error instanceof Error ? error.message : "Could not switch workspace.");
    } finally {
      setSwitching(false);
    }
  }

  const closeMobile = () => setMobileOpen(false);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") { event.preventDefault(); setSearchOpen(true); }
      if (event.key === "Escape") { setSearchOpen(false); setSearchQuery(""); }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const currentBrandSearch = (workspaces.find((item) => item.id === activeWorkspaceId)?.brands ?? []).map((brand) => ({
    label: brand.name,
    href: `/dashboard/brands/${encodeURIComponent(brand.id)}`,
    icon: "Brands",
    category: "Brand",
    keywords: `brand workspace ${brand.name}`,
  }));
  const accountSearch = visibleAccounts.map((account) => ({
    label: account.account_name || account.username || platformLabel(account.platform),
    href: `/dashboard/brands/${encodeURIComponent(account.brand_id)}/social-accounts`,
    icon: "Accounts",
    category: platformLabel(account.platform),
    keywords: `${account.platform} ${account.username ?? ""} ${account.account_name ?? ""} social account channel`,
  }));
  const pageSearch = [...contextNavigation, ...advancedNavigation, ...workspaceNavigation].map((item) => ({
    label: item.label,
    href: item.href,
    icon: item.label,
    category: "Page",
    keywords: `${item.href} ${item.label}`,
  }));
  const searchableItems = [...pageSearch, ...currentBrandSearch, ...accountSearch];
  const normalizedQuery = searchQuery.trim().toLocaleLowerCase();
  const filteredItems = searchableItems.filter((item) =>
    !normalizedQuery || `${item.label} ${item.keywords} ${item.category}`.toLocaleLowerCase().includes(normalizedQuery)
  ).slice(0, 18);

  return (
    <div className="bm-app min-h-screen" data-theme={theme} data-design-system="royal-studio">
      <div className="bm-scroll-progress" aria-hidden="true"><span /></div>
      <div className="bm-social-atmosphere" aria-hidden="true">
        <span className="bm-social-float bm-social-float--instagram">◎</span>
        <span className="bm-social-float bm-social-float--linkedin">in</span>
        <span className="bm-social-float bm-social-float--tiktok">♪</span>
        <span className="bm-social-float bm-social-float--facebook">f</span>
        <span className="bm-social-float bm-social-float--x">𝕏</span>
        <span className="bm-social-float bm-social-float--pinterest">P</span>
      </div>
      <div className="flex min-h-screen">
        <aside aria-label="BrandMind primary navigation" className="bm-sidebar bm-control-dock hidden w-[222px] shrink-0 border-r border-white/[0.07] bg-[#0a0b0f]/95 lg:flex lg:flex-col">
          <div className="bm-dock-brand px-5 pb-6 pt-6">
            <Link href="/dashboard" className="group flex items-center gap-3 rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-300/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0a0b0f]">
              <span className="bm-brandmark flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-[14px] border border-white/10 bg-white p-1 shadow-[0_0_35px_rgba(167,139,250,.18)]"><Image src="/brandmind-logo.webp" alt="BrandMind logo" width={36} height={36} priority className="h-full w-full object-contain" /></span>
              <span>
                <p className="bm-brand-wordmark text-[17px] font-bold tracking-[-0.03em]">BrandMind</p>
                <p className="bm-dock-attribution mt-0.5 text-[9px] font-bold uppercase tracking-[0.22em] text-white/35">POWERED BY PHOTEX</p><p className="bm-dock-purpose">Social media OS</p>
              </span>
            </Link>
          </div>

          <div className="bm-workspace-area px-4 pb-4">
            <div className="bm-workspace-switcher rounded-2xl border border-white/[0.09] bg-gradient-to-br from-white/[0.065] to-white/[0.02] p-3.5 shadow-[0_14px_40px_rgba(0,0,0,.18)]">
              <div className="flex items-center justify-between">
                <p className="bm-workspace-label text-[9px] font-bold uppercase tracking-[0.18em] text-white/35">Current workspace</p>
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-300 shadow-[0_0_12px_rgba(110,231,183,.7)]" />
              </div>
              <select
                value={activeWorkspaceId}
                disabled={switching}
                onChange={(event) => switchWorkspace(event.target.value)}
                className="bm-workspace-select mt-1.5 w-full appearance-none rounded-lg bg-transparent pr-5 text-sm font-semibold text-white outline-none focus-visible:ring-2 focus-visible:ring-violet-300/70" aria-label="Switch workspace or brand"
              >
                {workspaces.map((workspace) => (
                  <option key={workspace.id} value={workspace.id} className="bg-[#11131a] text-white">{workspace.name}</option>
                ))}
              </select>
              <div className="bm-workspace-context" aria-live="polite"><span className="bm-context-dot" aria-hidden="true" />{visibleAccounts.length} linked channel{visibleAccounts.length === 1 ? "" : "s"}</div>
              {switchError && <p role="alert" className="bm-switch-error">{switchError}</p>}
            </div>
          </div>

          <nav className="bm-scrollbar bm-dock-navigation flex-1 overflow-y-auto px-3.5 pb-5">
            <NavGroup>
              <SectionLabel>Workspace</SectionLabel>
              <div className="mt-2">
              {contextNavigation.map((item) => (
                <NavItem key={item.href} {...item} active={isActive(pathname, item.href)} />
              ))}
              </div>
              <details className="bm-more-navigation bm-nav-more group mt-3 px-1" open={moreOpen} onToggle={(event)=>setMoreOpen(event.currentTarget.open)}>
                <summary className="cursor-pointer rounded-xl px-3 py-2.5 text-xs font-semibold text-white/65 transition hover:bg-white/10"><span className="bm-more-title">More tools</span><span className="bm-more-chevron" aria-hidden="true">⌄</span></summary>
                <div className="mt-1">{advancedNavigation.map(item=><NavItem key={item.href} {...item} active={isActive(pathname,item.href)} />)}</div>
              </details>
            </NavGroup>

            <div className="bm-dock-channels mt-8">
              <div className="flex items-center justify-between px-2">
                <SectionLabel>Connected channels</SectionLabel>
                <Link href={accountsUrl} className="bm-dock-manage text-[10px] font-semibold text-white/35 hover:text-white/70">Manage</Link>
              </div>
              <div className="mt-2 space-y-1">
                {visibleAccounts.length ? visibleAccounts.slice(0, 5).map((account) => (
                  <Link key={account.id} href={accountsUrl} title={`${account.account_name || account.username || platformLabel(account.platform)} · ${platformLabel(account.platform)}`} data-platform={account.platform} className="bm-connected-account group flex items-center gap-2.5 rounded-xl border border-transparent px-2.5 py-2 text-sm text-white/55 transition hover:border-white/[0.06] hover:bg-white/[0.045] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-300/80">
                    <span className="bm-connected-icon flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/[0.08] bg-white/[0.035] text-[10px] font-bold text-white/80 transition group-hover:border-white/15"><SocialPlatformIcon platform={account.platform} size={16} /></span>
                    <span className="min-w-0">
                      <span className="bm-connected-name block truncate text-xs font-medium">{account.account_name || account.username || platformLabel(account.platform)}</span>
                      <span className="bm-connected-platform block truncate text-[10px] text-white/30">{platformLabel(account.platform)}</span>
                    </span>
                    <span className="bm-linked-dot ml-auto" aria-label="Linked to this workspace" />
                  </Link>
                )) : (
                  <div className="bm-no-channels rounded-xl border border-dashed border-white/10 px-3 py-3 text-xs leading-5 text-white/35">No channels linked yet.</div>
                )}
              </div>
              <Link href={accountsUrl} className="bm-add-channel">+ Connect a channel</Link>
            </div>

            <div className="mt-7">
              <SectionLabel>Workspace</SectionLabel>
              <div className="mt-2 space-y-1">
                {workspaceNavigation.map((item) => (
                  <NavItem key={item.href} {...item} active={isActive(pathname, item.href)} compact />
                ))}
              </div>
            </div>
          </nav>

          <div className="bm-dock-profile border-t border-white/[0.07] bg-black/10 p-3.5">
            <div className="bm-dock-profile-card flex items-center gap-3 rounded-2xl border border-white/[0.06] bg-white/[0.03] p-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-violet-300 via-fuchsia-300 to-cyan-200 text-xs font-black text-zinc-900 shadow-[0_0_20px_rgba(167,139,250,.15)]">
                {(email[0] || "A").toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[11px] font-medium text-white/75">{email}</p>
                <p className="text-[10px] text-white/30">Personal account</p>
              </div>
              <form action="/auth/signout" method="post">
                <button type="submit" className="rounded-lg px-2 py-1 text-xs text-white/30 transition hover:bg-white/[0.06] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-300/80" title="Sign out">↗</button>
              </form>
            </div>
          </div>
        </aside>

        <div className="min-w-0 flex-1">
          <header className="bm-topbar sticky top-0 z-30 border-b border-white/[0.07] bg-[#08090c]/78 shadow-[0_8px_32px_rgba(0,0,0,.16)] backdrop-blur-2xl">
            <div className="bm-topbar-inner flex h-[66px] items-center gap-3 px-4 sm:px-5 lg:px-7">
              <button type="button" onClick={() => setMobileOpen(true)} className="bm-mobile-menu rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-sm text-white/70 transition hover:bg-white/[0.08] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-300/80 lg:hidden">☰</button>
              <button type="button" onClick={() => setSearchOpen(true)} className="bm-mobile-search lg:hidden" aria-label="Search pages and channels"><NavSymbol name="Search" /></button>
              <div className="bm-topbar-context hidden min-w-0 items-center gap-3 lg:flex">
                <span className="bm-topbar-breadcrumb text-xs text-white/30">Workspace</span>
                <span className="h-1 w-1 rounded-full bg-white/20" />
                <span className="max-w-[260px] truncate text-sm font-medium text-white/80">{activeWorkspaceName}</span>
              </div>
              <button type="button" onClick={() => setSearchOpen(true)} aria-label="Search BrandMind (Ctrl or Command K)" className="bm-top-search mx-auto hidden w-full max-w-[560px] items-center rounded-2xl border border-white/[0.09] bg-white/[0.035] px-4 py-2.5 text-left text-sm text-white/35 shadow-[inset_0_1px_0_rgba(255,255,255,.03)] transition hover:border-white/[0.14] hover:bg-white/[0.05] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-300 lg:flex">
                <span className="mr-3 text-white/45">⌕</span>
                Search posts, brands, channels…
                <span className="ml-auto rounded-md border border-white/10 px-1.5 py-0.5 text-[9px] text-white/25">Ctrl K</span>
              </button>
              <div className="bm-topbar-actions ml-auto flex items-center gap-2.5">
                <Link href="/" title="BrandMind website" aria-label="BrandMind website home" className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-current/15 px-2.5 py-2 text-xs font-semibold text-current focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400">
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="m3 10 9-7 9 7v10h-6v-7H9v7H3z" strokeLinejoin="round"/></svg><span className="hidden md:inline">Website</span>
                </Link>
                <div className="bm-theme-control bm-appearance-menu">
                  <button
                    type="button"
                    aria-haspopup="menu"
                    aria-expanded={themeOpen}
                    onClick={() => setThemeOpen((open) => !open)}
                    className="rounded-xl border border-white/10 bg-white/[0.035] px-3 py-2 text-sm text-white/60 hover:border-white/15 hover:bg-white/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-300/80"
                    title="Change appearance"
                  >
                    ◐ <span className="ml-1 hidden md:inline">{theme === "pearl" ? "Pearl" : "Midnight"}</span>
                  </button>
                  {themeOpen && (
                    <div className="bm-theme-menu" role="menu" aria-label="Appearance">
                      {(["pearl", "obsidian"] as const).map((option) => (
                        <button
                          key={option}
                          type="button"
                          role="menuitem"
                          data-active={theme === option}
                          onClick={() => selectTheme(option)}
                          className="bm-theme-option"
                        >
                          <span className="bm-theme-dot" />
                          {option === "pearl" ? "Royal Pearl" : "Midnight Studio"}
                          {theme === option && <span className="ml-auto">✓</span>}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <div className="relative hidden sm:block">
                  <button type="button" aria-expanded={notificationsOpen} aria-haspopup="dialog" onClick={() => setNotificationsOpen((open) => !open)} className="relative rounded-xl border border-white/10 bg-white/[0.035] px-3 py-2 text-sm text-white/55 transition hover:border-white/15 hover:bg-white/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-300/80" aria-label="Workspace notifications"><NavSymbol name="Alerts" /><span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-cyan-300" /></button>
                  {notificationsOpen && <div role="dialog" aria-label="Workspace status" className="absolute right-0 top-[calc(100%+10px)] z-[80] w-[min(88vw,320px)] rounded-2xl border border-white/10 bg-[#101219] p-4 shadow-[0_24px_70px_rgba(0,0,0,.45)]"><div className="flex items-center justify-between"><p className="text-sm font-semibold text-white">Workspace status</p><button type="button" onClick={() => setNotificationsOpen(false)} className="rounded-md px-2 py-1 text-white/40 hover:bg-white/5" aria-label="Close notifications">×</button></div><div className="mt-3 flex gap-3 rounded-xl border border-white/[0.07] bg-white/[0.025] p-3"><span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-cyan-300" /><div><p className="text-xs font-semibold text-white/80">{visibleAccounts.length} connected channel{visibleAccounts.length===1?"":"s"}</p><p className="mt-1 text-[11px] leading-5 text-white/40">{visibleAccounts.length ? "Review account health and publishing permissions before scheduling." : "Connect a social account to unlock publishing and channel-level status."}</p><Link href={accountsUrl} onClick={() => setNotificationsOpen(false)} className="mt-2 inline-flex text-[11px] font-semibold text-cyan-200 hover:text-white">Review accounts →</Link></div></div><p className="mt-3 text-[10px] leading-4 text-white/25">This panel shows account setup status only; it does not claim to monitor live provider incidents.</p></div>}
                </div>
                <Link href="/dashboard/content-studio" className="bm-action-primary bm-top-create bm-primary-button rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-zinc-950 shadow-[0_8px_30px_rgba(255,255,255,.08)] transition hover:-translate-y-0.5 hover:bg-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-300 focus-visible:ring-offset-2 focus-visible:ring-offset-[#08090c]">
                  + Create
                </Link>
              </div>
            </div>
          </header>

          <main className="min-h-[calc(100vh-4.25rem)]">{children}</main>
        </div>
      </div>

      {searchOpen && (
        <div className="fixed inset-0 z-[90] flex items-start justify-center bg-black/70 px-4 pt-[12vh] backdrop-blur-md" role="dialog" aria-modal="true" aria-label="Search BrandMind">
          <button type="button" aria-label="Close search" className="absolute inset-0 cursor-default" onClick={() => { setSearchOpen(false); setSearchQuery(""); }} />
          <div className="relative w-full max-w-xl overflow-hidden rounded-2xl border border-white/10 bg-[#101219] shadow-[0_30px_100px_rgba(0,0,0,.55)]">
            <div className="flex items-center gap-3 border-b border-white/[0.08] px-5 py-4"><span className="text-xl text-violet-200">⌕</span><input autoFocus value={searchQuery}
  onChange={(event) => { setSearchQuery(event.target.value); setSearchSelection(0); }}
  onKeyDown={(event) => {
    if (event.key === "ArrowDown") { event.preventDefault(); setSearchSelection((index) => Math.min(filteredItems.length - 1, index + 1)); }
    if (event.key === "ArrowUp") { event.preventDefault(); setSearchSelection((index) => Math.max(0, index - 1)); }
    if (event.key === "Enter" && filteredItems.length) {
      event.preventDefault();
      router.push(filteredItems[Math.min(searchSelection, filteredItems.length - 1)].href);
      setSearchOpen(false); setSearchQuery(""); setSearchSelection(0);
    }
  }}
  aria-label="Search pages, brands and linked channels"
  placeholder="Search pages, brands, channels…" className="bm-command-input min-w-0 flex-1 bg-transparent text-sm text-white outline-none placeholder:text-white/30" /><kbd className="rounded-md border border-white/10 px-2 py-1 text-[10px] text-white/35">ESC</kbd></div>
            <div className="max-h-[50vh] overflow-y-auto p-2">
              {filteredItems.length ? filteredItems.map((item, index) => (
                <Link key={`${item.category}-${item.href}-${index}`} href={item.href}
                  onMouseEnter={() => setSearchSelection(index)}
                  onClick={() => { setSearchOpen(false); setSearchQuery(""); setSearchSelection(0); }}
                  data-selected={searchSelection === index}
                  className="bm-command-result flex items-center gap-3 rounded-xl px-3 py-3 text-sm text-white/70 hover:bg-white/[0.06] hover:text-white">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/[0.05] text-white/55"><NavSymbol name={item.icon} /></span>
                  <span className="min-w-0 flex-1 truncate">{item.label}</span>
                  <span className="bm-command-type">{item.category}</span>
                  <span className="text-xs text-white/25" aria-hidden="true">↗</span>
                </Link>
              )) : <p className="px-4 py-8 text-center text-sm text-white/35">No matches in this workspace.</p>}
            </div>
            <div className="bm-command-footer border-t border-white/[0.07] px-5 py-3 text-[10px] text-white/25">↑↓ Select · Enter Open · Esc Close · Results stay in this workspace</div>
          </div>
        </div>
      )}

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button aria-label="Close navigation" onClick={closeMobile} className="absolute inset-0 bg-black/75 backdrop-blur-md" />
          <aside className="bm-app-mobile-drawer relative flex h-full w-[min(88vw,340px)] flex-col border-r border-white/10 bg-[#0a0b0f] shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/[0.07] px-5 py-5">
              <div>
                <div className="flex items-center gap-2.5"><span className="flex h-8 w-8 items-center justify-center overflow-hidden rounded-lg bg-white p-0.5"><Image src="/brandmind-logo.webp" alt="" width={30} height={30} className="h-full w-full object-contain" /></span><p className="text-lg font-bold">BrandMind</p></div>
                <select value={activeWorkspaceId} disabled={switching} onChange={(event) => switchWorkspace(event.target.value)} className="mt-1 max-w-[220px] rounded-lg bg-transparent text-xs font-semibold text-white/55 outline-none focus-visible:ring-2 focus-visible:ring-violet-300/70">
                  {workspaces.map((workspace) => <option key={workspace.id} value={workspace.id} className="bg-[#11131a] text-white">{workspace.name}</option>)}
                </select>
                {switchError && <p role="alert" className="bm-switch-error">{switchError}</p>}
              </div>
              <button type="button" onClick={closeMobile} className="rounded-xl border border-white/10 px-3 py-2 text-white/60">×</button>
            </div>
            <nav className="bm-scrollbar flex-1 overflow-y-auto px-4 py-5">
              <NavGroup>{contextNavigation.map((item) => <NavItem key={item.href} {...item} active={isActive(pathname, item.href)} onClick={closeMobile} />)}</NavGroup><details className="mt-3 px-2" open={moreOpen} onToggle={(event)=>setMoreOpen(event.currentTarget.open)}><summary className="cursor-pointer rounded-xl px-3 py-2 text-xs text-white/70">More tools</summary><div className="mt-2">{advancedNavigation.map(item=><NavItem key={item.href} {...item} active={isActive(pathname,item.href)} onClick={closeMobile}/>)}</div></details>
              <div className="mt-7"><SectionLabel>Connected</SectionLabel><div className="mt-2 space-y-1">{visibleAccounts.slice(0,5).map((account) => <Link key={account.id} href={accountsUrl} onClick={closeMobile} className="bm-mobile-channel flex items-center gap-2.5 rounded-xl px-2.5 py-2.5 text-sm text-white/55 hover:bg-white/[0.05]"><span className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/10 text-[10px] font-bold"><SocialPlatformIcon platform={account.platform} size={15} /></span><span className="truncate">{account.account_name || account.username || platformLabel(account.platform)}</span></Link>)}{!visibleAccounts.length && <Link href={accountsUrl} onClick={closeMobile} className="block rounded-xl border border-dashed border-white/10 px-3 py-3 text-xs text-white/35">Connect your first channel.</Link>}</div></div>
              <div className="mt-7"><SectionLabel>Workspace</SectionLabel><div className="mt-2 space-y-1">{workspaceNavigation.map((item) => <NavItem key={item.href} {...item} active={isActive(pathname, item.href)} compact onClick={closeMobile} />)}</div></div>
            </nav>
            <div className="border-t border-white/[0.07] p-4"><p className="truncate text-xs text-white/45">{email}</p><form action="/auth/signout" method="post" className="mt-3"><button type="submit" className="w-full rounded-xl border border-white/10 px-3 py-2 text-sm font-semibold text-white/70">Sign out</button></form></div>
          </aside>
        </div>
      )}
    </div>
  );
}

function NavSymbol({ name }: { name: string }) {
  const common = { fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  const shapes: Record<string, React.ReactNode> = {
    Search: <><circle cx="11" cy="11" r="7"/><path d="m16 16 5 5"/></>,
    Alerts: <><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></>,
    Home: <><path d="m3 10 9-7 9 7v10H3z" /><path d="M9 20v-7h6v7" /></>,
    "Design Studio": <><rect x="3" y="3" width="18" height="18" rx="3"/><path d="M6 18 11 8l4 7 3-4 3 5M7 6h.01"/></>,
    Create: <><path d="M12 20h9" /><path d="m16 4 4 4-12 12-5 1 1-5z" /></>,
    Calendar: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M7 3v4M17 3v4M3 10h18" /></>,
    Accounts: <><circle cx="9" cy="8" r="3" /><path d="M3 20v-2a6 6 0 0 1 12 0v2M17 6h4M19 4v4" /></>,
    Analytics: <><path d="M4 20V11M10 20V6M16 20v-9M22 20V3" /><path d="M2 21h21" /></>,
    Library: <><rect x="3" y="3" width="18" height="18" rx="2" /><path d="M8 8h8M8 12h8M8 16h5" /></>,
    Brands: <><path d="M12 2 3 6v12l9 4 9-4V6zM3 6l9 5 9-5M12 11v11" /></>,
    "AI Agents": <><rect x="5" y="8" width="14" height="12" rx="3" /><path d="M12 3v5M9 14h.01M15 14h.01M9 18h6" /></>,
    Plans: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 10h18M7 15h4" /></>,
    Settings: <><circle cx="12" cy="12" r="3" /><path d="M12 2v2M12 20v2M22 12h-2M4 12H2m17.1-7.1-1.4 1.4M6.3 17.7l-1.4 1.4m14.2 0-1.4-1.4M6.3 6.3 4.9 4.9" /></>,
    "Ideation Studio": <><path d="M9 18h6M10 22h4" /><path d="M8 15a7 7 0 1 1 8 0l-1 3H9z" /></>,
  };
  return <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" {...common}>{shapes[name] ?? <circle cx="12" cy="12" r="8" />}</svg>;
}

function NavGroup({ children }: { children: React.ReactNode }) {
  return <div className="space-y-1">{children}</div>;
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return <p className="bm-dock-section-label px-2 text-[9px] font-bold uppercase tracking-[0.2em] text-white/25">{children}</p>;
}

function NavItem({
  label,
  href,
  icon,
  active,
  compact = false,
  newTab = false,
  onClick,
}: {
  label: string;
  href: string;
  icon?: string;
  active: boolean;
  compact?: boolean;
  newTab?: boolean;
  onClick?: () => void;
}) {
  return (
    <Link
      href={href}
      data-nav-section={navigationCategory(href)}
      aria-current={active ? "page" : undefined}
      target={newTab ? "_blank" : undefined}
      rel={newTab ? "noopener noreferrer" : undefined}
      onClick={onClick}
      className={`bm-nav-link group flex items-center gap-3 rounded-xl ${compact ? "px-2.5" : "px-3"} py-2.5 text-sm font-medium transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-300/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0a0b0f] ${active ? "bg-white/[0.09] text-white shadow-[inset_0_1px_0_rgba(255,255,255,.05)]" : "text-white/50 hover:bg-white/[0.045] hover:text-white"}`}
    >
      {icon && <span className="bm-nav-icon" aria-hidden="true"><NavSymbol name={label} /></span>}
      <span>{label}</span>
      {active && <span className="ml-auto h-1.5 w-1.5 rounded-full bg-violet-300 shadow-[0_0_10px_rgba(167,139,250,.9)]" />}
    </Link>
  );
}
