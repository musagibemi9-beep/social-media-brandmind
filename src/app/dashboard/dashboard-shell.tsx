"use client";
import AppIcon from "@/components/app-icon";
import SocialPlatformIcon from "@/components/social-platform-icon";


import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { resolveAccountScope, visibleSocialAccounts } from "@/lib/social/brand-account-scope";
import {prioritizeTools} from "@/lib/workspaces/experience-profile";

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
  preferenceRole?:unknown;
  preferenceGoals?:unknown;
};

const mainNavigation = [
  { label: "Home", href: "/dashboard", icon: "home" },
  { label: "Create", href: "/dashboard/create", icon: "create" },
  { label: "Publish", href: "/dashboard/calendar", icon: "calendar" },
  { label: "Engage", href: "/dashboard/crm/inbox", icon: "inbox" },
  { label: "Analyze", href: "/dashboard/analytics", icon: "analytics" },
  { label: "Channels", href: "/dashboard/social-accounts", icon: "accounts" },
  { label: "All tools", href: "/dashboard/tools", icon: "tools" },
];
const advancedNavigation = [
  { label: "Community", href: "/dashboard/community", icon: "inbox" },
  { label: "Plan Studio", href: "/ideation-studio", icon: "plan", newTab: true },
  { label: "Design Studio", href: "/dashboard/design-studio", icon: "design" },
  { label: "Library", href: "/dashboard/content", icon: "library" },
  { label: "Social history", href: "/dashboard/social-history", icon: "history" },
  { label: "CRM", href: "/dashboard/crm", icon: "crm" },
  { label: "AI Agents", href: "/dashboard/agents", icon: "agents" },
  { label: "Brands", href: "/dashboard/brands", icon: "brands" },
  { label: "Brand Intelligence", href: "/dashboard/intelligence", icon: "intelligence" },
  { label: "Publishing recovery", href: "/dashboard/publishing/recovery", icon: "recovery" },
  { label: "Usage & extensions", href: "/dashboard/plans", icon: "usage" },
];

const workspaceNavigation = [
  { label: "Integrations", href: "/dashboard/integrations", icon: "integrations" },
  { label: "Settings", href: "/dashboard/settings", icon: "settings" },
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
  if (href.includes("/tools")) return "tools";
  if (href.includes("/integrations")) return "integrations";
  if (href.includes("/intelligence")) return "intelligence";
  if (href.startsWith("/dashboard/analytics")) return "analytics";
  if (href.startsWith("/dashboard/social-history")) return "library";
  if (href.startsWith("/dashboard/calendar")) return "calendar";
  if (href.includes("social-accounts")) return "accounts";
  if (href.includes("design-studio")) return "design";
  if (href.includes("content-studio")||href==="/dashboard/create") return "create";
  if (href.includes("publishing")) return "publishing";
  if (href.includes("plans")) return "plans";
  if (href.includes("settings")) return "settings";
  if (href.includes("/crm/inbox")) return "inbox";
  if (href.includes("/crm")) return "crm";
  if (href.includes("agents")) return "agents";
  if (href.includes("brands")) return "brands";
  if (href.includes("ideation")) return "ideation";
  return "library";
}

function isActive(pathname: string, href: string) {
  if(href==="/dashboard/create")return pathname===href||pathname.startsWith("/dashboard/content-studio");
  if(href.includes("social-accounts"))return pathname.includes("/social-accounts");
  if(href==="/dashboard/calendar")return pathname===href||pathname.startsWith("/dashboard/publishing/");
  if (href === "/dashboard"||href==="/dashboard/crm") return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}

export default function DashboardShell({
  children,
  workspaceName,
  workspaceId,
  workspaces,
  email,
  accounts,
  preferenceRole,
}: DashboardShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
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
  const developerNavigation={label:"Developer settings",href:"/dashboard/settings?view=developer",icon:"settings"};
  const navigationCatalog=[...mainNavigation,...advancedNavigation,...workspaceNavigation,developerNavigation];
  const contextNavigation = mainNavigation.map(item=>item.label==="Channels"?{...item,href:accountsUrl}:item);
  const primaryLabels=new Set(contextNavigation.map(item=>item.label));
  const orderedTools=prioritizeTools([...mainNavigation.filter(item=>!primaryLabels.has(item.label)),...advancedNavigation.filter(item=>!primaryLabels.has(item.label)),developerNavigation].filter(item=>!primaryLabels.has(item.label)),preferenceRole);
  const toolGroups=[{name:"Creative studios",labels:["Create","Plan Studio","Design Studio","Library"]},{name:"Brand & customers",labels:["Brands","Brand Intelligence","CRM","Inbox","Community"]},{name:"Publishing & insights",labels:["Publish","Insights","Social history","Publishing recovery"]},{name:"Intelligence & access",labels:["AI Agents","Usage & extensions","Developer settings"]}].map(group=>({name:group.name,items:orderedTools.filter(item=>group.labels.includes(item.label))})).filter(group=>group.items.length);
  const channelNavigation={label:"Social accounts",href:accountsUrl,icon:"accounts"};


  useEffect(() => {
    let active = true;
    const saved = window.localStorage.getItem("brandmind-theme");
    // Restore the two supported design systems. Older experimental palettes
    // migrate to the accessible Studio Light theme rather than broken overrides.
    queueMicrotask(() => {
      if (active) setTheme(saved === "obsidian" ? "obsidian" : "pearl");
    });
    return () => { active = false; };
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
      // A full navigation is required after changing the workspace cookie.
      // It prevents stale client state and cached posts from the previous brand.
      window.location.assign("/dashboard");
    } catch (error) {
      setSwitchError(error instanceof Error ? error.message : "Could not switch workspace.");
    } finally {
      setSwitching(false);
    }
  }

  const closeMobile = () => setMobileOpen(false);
  useEffect(() => {
    let active = true;
    queueMicrotask(() => { if (active) setMobileOpen(false); });
    return () => { active = false; };
  }, [pathname]);
  useEffect(() => {
    if (!mobileOpen) return;
    const handleEscape = (event: KeyboardEvent) => { if (event.key === "Escape") setMobileOpen(false); };
    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [mobileOpen]);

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
  const pageSearch = [...navigationCatalog, channelNavigation].map((item) => ({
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

  if(pathname==="/dashboard/onboarding")return <div className="bm-app arstar-dashboard min-h-screen" data-theme={theme} data-design-system="publishing-workspace"><main id="workspace-content" className="min-h-screen">{children}</main></div>;

  return (
    <div className="bm-app arstar-dashboard min-h-screen" data-theme={theme} data-design-system="publishing-workspace" data-canvas-workspace={pathname==="/dashboard/design-studio"?"true":"false"}>
      <a href="#workspace-content" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded focus:bg-white focus:px-3 focus:py-2 focus:text-sm focus:text-[#0f52ba]">Skip to workspace</a>
      <div className="flex min-h-screen">
        <aside aria-label="ARSTARCOM primary navigation" className="bm-sidebar bm-control-dock hidden w-[184px] shrink-0 border-r border-white/[0.07] bg-[#0a0b0f]/95 lg:flex lg:flex-col">
          <div className="bm-dock-brand px-3 py-3">
            <Link href="/dashboard" className="group flex items-center gap-3 rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-300/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0a0b0f]">
              <span className="arstar-dashboard-mark" aria-hidden="true">A</span>
              <span>
                <p className="bm-brand-wordmark text-[14px] font-bold tracking-[-0.03em]">ARSTARCOM</p>
                
              </span>
            </Link>
          </div>

          <div className="bm-workspace-area px-2 pb-2">
            <div className="bm-workspace-switcher rounded-2xl border border-white/[0.09] bg-gradient-to-br from-white/[0.065] to-white/[0.02] p-3.5 shadow-[0_14px_40px_rgba(0,0,0,.18)]">
              <div className="flex items-center justify-between">
                <p className="bm-workspace-label text-[9px] font-bold uppercase tracking-[0.18em] text-white/35">Brands</p>
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-300 shadow-[0_0_12px_rgba(110,231,183,.7)]" />
              </div>
              <select
                value={activeWorkspaceId}
                disabled={switching}
                onChange={(event) => switchWorkspace(event.target.value)}
                className="bm-workspace-select mt-1.5 w-full appearance-none rounded-lg bg-transparent pr-5 text-sm font-semibold text-white outline-none focus-visible:ring-2 focus-visible:ring-violet-300/70" aria-label="Switch brand group"
              >
                {workspaces.map((workspace) => (
                  <option key={workspace.id} value={workspace.id} className="bg-[#11131a] text-white">{workspace.name}</option>
                ))}
              </select>
              <div className="bm-workspace-context" aria-live="polite"><span className="bm-context-dot" aria-hidden="true" />{visibleAccounts.length} linked channel{visibleAccounts.length === 1 ? "" : "s"}</div>
              {switchError && <p role="alert" className="bm-switch-error">{switchError}</p>}
            </div>
          </div>

          <nav className="bm-scrollbar bm-dock-navigation flex-1 overflow-y-auto px-2 pb-2">
            <NewActions key={pathname+activeWorkspaceId} accountsUrl={accountsUrl}/>
            <NavGroup>
              <SectionLabel>Manage</SectionLabel>
              <div className="mt-2">
              {contextNavigation.map((item) => (
                <NavItem key={item.href} {...item} active={isActive(pathname, item.href)} />
              ))}
              </div>
              <ChannelLinks key={activeWorkspaceId+":"+accountsUrl} accounts={visibleAccounts} accountsUrl={accountsUrl} brands={workspaces.find(w=>w.id===activeWorkspaceId)?.brands??[]}/>
              <details className="ar-expanded-tools ar-disclosure mt-3 px-1" open={advancedNavigation.some(item=>isActive(pathname,item.href)) || undefined}><summary>Studios &amp; tools</summary>
                
                <div className="ar-dock-tool-groups">{toolGroups.map(group=><div key={group.name} className="ar-dock-tool-group"><span className="ar-dock-group-label">{group.name}</span>{group.items.map(item=><NavItem key={item.href} {...item} active={isActive(pathname,item.href)} /> )}</div>)}</div>
              </details>
            </NavGroup>

            <div className="mt-4">
              <SectionLabel>Settings</SectionLabel>
              <div className="mt-2 space-y-1">
                {workspaceNavigation.filter(item=>!primaryLabels.has(item.label)).map((item) => (
                  <NavItem key={item.href} {...item} active={isActive(pathname, item.href)} compact />
                ))}
              </div>
            </div>
          </nav>

          <div className="bm-dock-profile border-t border-white/[0.07] bg-black/10 p-3.5">
            <div className="bm-dock-profile-card flex items-center gap-3 rounded-2xl border border-white/[0.06] bg-white/[0.03] p-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#0F52BA] text-xs font-bold text-white">
                {(email[0] || "A").toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[11px] font-medium text-white/75">{email}</p>
                <Link href="/dashboard/settings" className="ar-account-settings">Account settings</Link>
              </div>
              <form action="/auth/signout" method="post">
                <button type="submit" className="inline-flex items-center justify-center rounded-lg px-2 py-1 text-xs text-white/30 transition hover:bg-white/[0.06] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-300/80" title="Sign out" aria-label="Sign out"><AppIcon name="log-out" size={14}/></button>
              </form>
            </div>
          </div>
        </aside>

        <div className="min-w-0 flex-1">
          <header className="bm-topbar sticky top-0 z-30 border-b border-white/[0.07] bg-[#08090c]/78 shadow-[0_8px_32px_rgba(0,0,0,.16)] backdrop-blur-2xl">
            <div className="bm-topbar-inner flex h-[48px] items-center gap-3 px-4 sm:px-5 lg:px-7">
              <button type="button" onClick={() => setMobileOpen(true)} aria-label="Open navigation" aria-expanded={mobileOpen} className="bm-mobile-menu rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-sm text-white/70 transition hover:bg-white/[0.08] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-300/80 lg:hidden"><AppIcon name="menu"/></button>
              <button type="button" onClick={() => setSearchOpen(true)} className="bm-mobile-search lg:hidden" aria-label="Search pages and channels"><NavSymbol name="Search" /></button>
              <div className="bm-topbar-context hidden min-w-0 items-center gap-3 lg:flex">
                <span className="bm-topbar-breadcrumb text-xs text-white/30">Brand</span>
                <span className="h-1 w-1 rounded-full bg-white/20" />
                <span className="max-w-[260px] truncate text-sm font-medium text-white/80">{activeWorkspaceName}</span>
              </div>
              <button type="button" onClick={() => setSearchOpen(true)} aria-label="Search ARSTARCOM (Ctrl or Command K)" className="bm-top-search mx-auto hidden w-full max-w-[560px] items-center rounded-2xl border border-white/[0.09] bg-white/[0.035] px-4 py-2.5 text-left text-sm text-white/35 shadow-[inset_0_1px_0_rgba(255,255,255,.03)] transition hover:border-white/[0.14] hover:bg-white/[0.05] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-300 lg:flex">
                <span className="mr-3 inline-flex text-white/45"><AppIcon name="search" size={15}/></span>
                Search pages, brands, channels…
                <span className="ml-auto rounded-md border border-white/10 px-1.5 py-0.5 text-[9px] text-white/25">Ctrl K</span>
              </button>
              <div className="bm-topbar-actions ml-auto flex items-center gap-2.5">
                <Link href="/" title="ARSTARCOM website" aria-label="ARSTARCOM website home" className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-current/15 px-2.5 py-2 text-xs font-semibold text-current focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400">
                  <AppIcon name="home" size={16}/><span className="hidden md:inline">Website</span>
                </Link>
                <div className="bm-theme-control bm-appearance-menu">
                  <button
                    type="button"
                    aria-haspopup="menu"
                    aria-expanded={themeOpen}
                    onClick={() => setThemeOpen((open) => !open)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.035] px-3 py-2 text-sm text-white/60 hover:border-white/15 hover:bg-white/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-300/80"
                    title="Change appearance"
                  >
                    <AppIcon name={theme === "pearl" ? "sun" : "moon"} size={15} />
                    <span className="hidden md:inline">{theme === "pearl" ? "Light" : "Dark"}</span>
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
                          {option === "pearl" ? "Light" : "Dark"}
                          {theme === option && <span className="ml-auto inline-flex"><AppIcon name="check" size={13}/></span>}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <div className="relative hidden sm:block">
                  <button type="button" aria-expanded={notificationsOpen} aria-haspopup="dialog" onClick={() => setNotificationsOpen((open) => !open)} className="relative rounded-xl border border-white/10 bg-white/[0.035] px-3 py-2 text-sm text-white/55 transition hover:border-white/15 hover:bg-white/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-300/80" aria-label="Workspace notifications" title="Workspace notifications"><NavSymbol name="Alerts" /><span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-cyan-300" /></button>
                  {notificationsOpen && <div role="dialog" aria-label="Account status" className="ar-alerts-popover absolute right-0 top-[calc(100%+10px)] z-[80] w-[min(88vw,320px)] rounded-2xl border border-white/10 bg-[#101219] p-4 shadow-[0_24px_70px_rgba(0,0,0,.45)]"><div className="flex items-center justify-between"><p className="text-sm font-semibold text-white">Account status</p><button type="button" onClick={() => setNotificationsOpen(false)} className="rounded-md px-2 py-1 text-white/40 hover:bg-white/5" aria-label="Close notifications"><AppIcon name="x" size={14}/></button></div><div className="mt-3 flex gap-3 rounded-xl border border-white/[0.07] bg-white/[0.025] p-3"><span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-cyan-300" /><div><p className="text-xs font-semibold text-white/80">{visibleAccounts.length} connected channel{visibleAccounts.length===1?"":"s"}</p><p className="mt-1 text-[11px] leading-5 text-white/40">{visibleAccounts.length ? "" : "Connect an account."}</p><Link href={accountsUrl} onClick={() => setNotificationsOpen(false)} className="mt-2 inline-flex text-[11px] font-semibold text-cyan-200 hover:text-white">Accounts</Link></div></div><p className="mt-3 text-[10px] leading-4 text-white/25"></p></div>}
                </div>
                <Link href="/dashboard/content-studio" className="bm-action-primary bm-top-create bm-primary-button inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-zinc-950 shadow-[0_8px_30px_rgba(255,255,255,.08)] transition hover:-translate-y-0.5 hover:bg-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-300 focus-visible:ring-offset-2 focus-visible:ring-offset-[#08090c]" title="Create a new post">
                  <AppIcon name="plus" size={15} /> New post
                </Link>
              </div>
            </div>
          </header>

          <main id="workspace-content" tabIndex={-1} className="min-h-[calc(100vh-4.25rem)]">{children}</main>
        </div>
      </div>

      {searchOpen && (
        <div className="fixed inset-0 z-[90] flex items-start justify-center bg-black/70 px-4 pt-[12vh] backdrop-blur-md" role="dialog" aria-modal="true" aria-label="Search ARSTARCOM">
          <button type="button" aria-label="Close search" className="absolute inset-0 cursor-default" onClick={() => { setSearchOpen(false); setSearchQuery(""); }} />
          <div className="ar-search-modal relative w-full max-w-xl overflow-hidden rounded-2xl border border-white/10 bg-[#101219] shadow-[0_30px_100px_rgba(0,0,0,.55)]">
            <div className="flex items-center gap-3 border-b border-white/[0.08] px-5 py-4"><span className="inline-flex text-violet-200"><AppIcon name="search" size={18}/></span><input autoFocus value={searchQuery}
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
                  <span className="inline-flex text-white/25" aria-hidden="true"><AppIcon name="arrow-right" size={13}/></span>
                </Link>
              )) : <p className="px-4 py-8 text-center text-sm text-white/35">No matches in this workspace.</p>}
            </div>
            <div className="bm-command-footer border-t border-white/[0.07] px-5 py-3 text-[10px] text-white/25">↑↓ Select · Enter Open · Esc Close · Results stay in this workspace</div>
          </div>
        </div>
      )}

      {mobileOpen && (
        <div className="ar-nav-drawer fixed inset-0 z-50 lg:hidden">
          <button aria-label="Close navigation" onClick={closeMobile} className="absolute inset-0 bg-black/75 backdrop-blur-md" />
          <aside aria-label="Workspace navigation" className="bm-app-mobile-drawer relative flex h-full w-[min(88vw,340px)] flex-col border-r border-white/10 bg-[#0a0b0f] shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/[0.07] px-5 py-5">
              <div>
                <div className="flex items-center gap-2.5"><span className="arstar-dashboard-mark" aria-hidden="true">A</span><p className="text-lg font-bold">ARSTARCOM</p></div>
                <select value={activeWorkspaceId} disabled={switching} onChange={(event) => switchWorkspace(event.target.value)} className="mt-1 max-w-[220px] rounded-lg bg-transparent text-xs font-semibold text-white/55 outline-none focus-visible:ring-2 focus-visible:ring-violet-300/70">
                  {workspaces.map((workspace) => <option key={workspace.id} value={workspace.id} className="bg-[#11131a] text-white">{workspace.name}</option>)}
                </select>
                {switchError && <p role="alert" className="bm-switch-error">{switchError}</p>}
              </div>
              <button type="button" onClick={closeMobile} aria-label="Close navigation" className="inline-flex items-center justify-center rounded-xl border border-white/10 px-3 py-2 text-white/60"><AppIcon name="x" size={16}/></button>
            </div>
            <nav className="bm-scrollbar flex-1 overflow-y-auto px-4 py-5">
              <NewActions key={pathname+activeWorkspaceId} accountsUrl={accountsUrl} onNavigate={closeMobile}/><NavGroup>{contextNavigation.map((item) => <NavItem key={item.href} {...item} active={isActive(pathname, item.href)} onClick={closeMobile} />)}</NavGroup><details className="ar-expanded-tools ar-disclosure mt-3 px-2" open={advancedNavigation.some(item=>isActive(pathname,item.href)) || undefined}><summary>Studios &amp; tools</summary><div className="ar-dock-tool-groups">{toolGroups.map(group=><div key={group.name} className="ar-dock-tool-group"><span className="ar-dock-group-label">{group.name}</span>{group.items.map(item=><NavItem key={item.href} {...item} active={isActive(pathname,item.href)} onClick={closeMobile}/> )}</div>)}</div></details>
              <ChannelLinks key={activeWorkspaceId+":"+accountsUrl} accounts={visibleAccounts} accountsUrl={accountsUrl} brands={workspaces.find(w=>w.id===activeWorkspaceId)?.brands??[]} onNavigate={closeMobile}/>
              <div className="mt-7"><SectionLabel>Settings</SectionLabel><div className="mt-2 space-y-1">{workspaceNavigation.filter(item=>!primaryLabels.has(item.label)).map((item) => <NavItem key={item.href} {...item} active={isActive(pathname, item.href)} compact onClick={closeMobile} />)}</div></div>
            </nav>
            <div className="border-t border-white/[0.07] p-4"><p className="truncate text-xs text-white/45">{email}</p><form action="/auth/signout" method="post" className="mt-3"><button type="submit" className="w-full rounded-xl border border-white/10 px-3 py-2 text-sm font-semibold text-white/70">Sign out</button></form></div>
          </aside>
        </div>
      )}
    </div>
  );
}

function NavSymbol({ name }: { name: string }) {
  if(name==="Home")name="Overview";if(name==="Publish")name="Calendar";if(name==="Insights")name="Analytics";if(name==="Publishing recovery")name="Publishing";if(name==="Inbox"||name==="Community")return <AppIcon name="message-circle"/>;
  if(name==="Developer settings")name="Settings";
  if(name==="CRM")return <AppIcon name="users"/>;
  if(name==="Social history")return <AppIcon name="layout-grid"/>;
  const common = { fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  const shapes: Record<string, React.ReactNode> = {
    "All tools": <><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></>,
    Integrations: <><path d="M8 3v5M16 3v5M6 8h12v4a6 6 0 0 1-12 0zM12 18v3"/></>,
    "Brand Intelligence": <><circle cx="12" cy="12" r="8"/><path d="M12 4v16M4 12h16"/></>,
    Publishing: <><path d="m3 4 18 8-18 8 4-8zM7 12h14"/></>,
    Search: <><circle cx="11" cy="11" r="7"/><path d="m16 16 5 5"/></>,
    Alerts: <><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></>,
    Overview: <><path d="m3 10 9-7 9 7v10H3z" /><path d="M9 20v-7h6v7" /></>,
    "Design Studio": <><rect x="3" y="3" width="18" height="18" rx="3"/><path d="M6 18 11 8l4 7 3-4 3 5M7 6h.01"/></>,
    Create: <><path d="M12 20h9" /><path d="m16 4 4 4-12 12-5 1 1-5z" /></>,
    Calendar: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M7 3v4M17 3v4M3 10h18" /></>,
    "Social accounts": <><circle cx="9" cy="8" r="3" /><path d="M3 20v-2a6 6 0 0 1 12 0v2M17 6h4M19 4v4" /></>,
    Analytics: <><path d="M4 20V11M10 20V6M16 20v-9M22 20V3" /><path d="M2 21h21" /></>,
    Library: <><rect x="3" y="3" width="18" height="18" rx="2" /><path d="M8 8h8M8 12h8M8 16h5" /></>,
    Brands: <><path d="M12 2 3 6v12l9 4 9-4V6zM3 6l9 5 9-5M12 11v11" /></>,
    "AI Agents": <><rect x="5" y="8" width="14" height="12" rx="3" /><path d="M12 3v5M9 14h.01M15 14h.01M9 18h6" /></>,
    "Usage & extensions": <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 10h18M7 15h4" /></>,
    Settings: <><circle cx="12" cy="12" r="3" /><path d="M12 2v2M12 20v2M22 12h-2M4 12H2m17.1-7.1-1.4 1.4M6.3 17.7l-1.4 1.4m14.2 0-1.4-1.4M6.3 6.3 4.9 4.9" /></>,
    "Plan Studio": <><path d="M9 18h6M10 22h4" /><path d="M8 15a7 7 0 1 1 8 0l-1 3H9z" /></>,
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
      className={`bm-nav-link group flex items-center gap-3 rounded-xl ${compact ? "px-2.5" : "px-3"} py-1.5 text-xs font-medium transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-300/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0a0b0f] ${active ? "bg-white/[0.09] text-white shadow-[inset_0_1px_0_rgba(255,255,255,.05)]" : "text-white/50 hover:bg-white/[0.045] hover:text-white"}`}
    >
      {icon && <span className="bm-nav-icon" aria-hidden="true"><NavSymbol name={label} /></span>}
      <span>{label}</span>
      {active && <span className="ml-auto h-1.5 w-1.5 rounded-full bg-violet-300 shadow-[0_0_10px_rgba(167,139,250,.9)]" />}
    </Link>
  );
}

function NewActions({accountsUrl,onNavigate}:{accountsUrl:string;onNavigate?:()=>void}){
 const actions=[{name:"Post",href:"/dashboard/content-studio",icon:"Create"},{name:"Ideas",href:"/dashboard/create",icon:"Plan Studio"},{name:"Design",href:"/dashboard/design-studio",icon:"Design Studio"},{name:"Connect channel",href:accountsUrl,icon:"Social accounts"},{name:"Connect cloud",href:"/dashboard/integrations",icon:"Integrations"}];
 const menu=useRef<HTMLDetailsElement>(null);
 return <details ref={menu} className="ar-new-actions"><summary><AppIcon name="plus" size={16}/> New</summary><div>{actions.map(action=><Link key={action.href} href={action.href} onClick={()=>{if(menu.current)menu.current.open=false;onNavigate?.();}}><NavSymbol name={action.icon}/><span>{action.name}</span></Link>)}</div></details>;
}
function ChannelLinks({accounts,accountsUrl,brands,onNavigate}:{accounts:Account[];accountsUrl:string;brands:{id:string;name:string}[];onNavigate?:()=>void}){
 const [expanded,setExpanded]=useState(false);
 const brandNames=new Map(brands.map(b=>[b.id,b.name]));
 const shown=expanded?accounts:accounts.slice(0,5);
 return <section className="ar-channel-links ar-channel-compact" aria-label="Connected channels">
  <div className="ar-channel-heading"><SectionLabel>Channels ({accounts.length})</SectionLabel><Link href={accountsUrl} onClick={onNavigate} aria-label="Manage or connect channels" title="Manage or connect channels"><AppIcon name="plus" size={14}/></Link></div>
  {shown.length?<div className="ar-channel-list">{shown.map(account=>{const name=account.account_name||account.username||platformLabel(account.platform),brand=brandNames.get(account.brand_id),platform=platformLabel(account.platform);return <Link key={account.id} className="ar-channel-row" href={"/dashboard/brands/"+encodeURIComponent(account.brand_id)+"/social-accounts"} onClick={onNavigate} title={[name,platform,brand,"Recorded as connected"].filter(Boolean).join(" · ")}><span className="ar-channel-icon" data-platform={account.platform}><SocialPlatformIcon platform={account.platform} size={16}/></span><span className="ar-channel-copy"><strong>{name}</strong><small>{platform}{brand?" · "+brand:""}</small></span><span className="ar-channel-connected-dot" aria-label="Recorded as connected"/></Link>})}</div>:<Link href={accountsUrl} onClick={onNavigate} className="ar-channel-empty">Connect your first channel</Link>}
  <div className="ar-channel-footer">{accounts.length>5&&<button type="button" aria-expanded={expanded} onClick={()=>setExpanded(v=>!v)}>{expanded?"Show fewer":"Show all "+accounts.length}</button>}<Link href={accountsUrl} onClick={onNavigate}>Manage</Link></div>
 </section>;
}
