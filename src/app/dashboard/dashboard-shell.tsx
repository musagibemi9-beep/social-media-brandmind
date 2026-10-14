"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";

type Account = {
  id: string;
  platform: string;
  account_name: string | null;
  username: string | null;
};

type Workspace = { id: string; name: string };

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
  { label: "Intelligence", href: "/dashboard/intelligence", icon: "✧" },
  { label: "Library", href: "/dashboard/content", icon: "▣" },
  { label: "Calendar", href: "/dashboard/calendar", icon: "◷" },
  { label: "Accounts", href: "/dashboard/social-accounts", icon: "◎" },
  { label: "Analytics", href: "/dashboard/analytics", icon: "◒" },
];

const workspaceNavigation = [
  { label: "Brands", href: "/dashboard/brands", icon: "◇" },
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
  const [switching, setSwitching] = useState(false);
  const [theme, setTheme] = useState<"aurora" | "obsidian" | "pearl" | "neon">("aurora");
  const [themeOpen, setThemeOpen] = useState(false);

  useEffect(() => {
    const saved = window.localStorage.getItem("brandmind-theme");
    if (saved === "aurora" || saved === "obsidian" || saved === "pearl" || saved === "neon") {
      setTheme(saved);
    }
  }, []);

  useEffect(() => {
    document.documentElement.style.background = theme === "pearl" ? "#f4f6fa" : "#08090c";
    window.localStorage.setItem("brandmind-theme", theme);
  }, [theme]);

  function selectTheme(nextTheme: typeof theme) {
    setTheme(nextTheme);
    setThemeOpen(false);
  }

  async function switchWorkspace(nextId: string) {
    if (!nextId || nextId === workspaceId) return;
    setSwitching(true);
    try {
      const response = await fetch("/api/workspace/switch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ workspaceId: nextId }),
      });
      if (!response.ok) throw new Error("Could not switch workspace.");
      router.refresh();
    } finally {
      setSwitching(false);
    }
  }

  const closeMobile = () => setMobileOpen(false);

  return (
    <div className="bm-app min-h-screen" data-theme={theme}>
      <div className="flex min-h-screen">
        <aside className="hidden w-[252px] shrink-0 border-r border-white/[0.07] bg-[#0a0b0f]/95 lg:flex lg:flex-col">
          <div className="px-5 pb-6 pt-6">
            <Link href="/dashboard" className="group flex items-center gap-3 rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-300/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0a0b0f]">
              <span className="bm-orb flex h-10 w-10 items-center justify-center rounded-[14px] text-lg font-black text-white shadow-[0_0_35px_rgba(167,139,250,.18)]">✦</span>
              <span>
                <p className="text-[17px] font-bold tracking-[-0.03em]">BrandMind</p>
                <p className="mt-0.5 text-[9px] font-bold uppercase tracking-[0.22em] text-white/35">Social Intelligence OS</p>
              </span>
            </Link>
          </div>

          <div className="px-4 pb-4">
            <div className="rounded-2xl border border-white/[0.09] bg-gradient-to-br from-white/[0.065] to-white/[0.02] p-3.5 shadow-[0_14px_40px_rgba(0,0,0,.18)]">
              <div className="flex items-center justify-between">
                <p className="text-[9px] font-bold uppercase tracking-[0.18em] text-white/35">Workspace</p>
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-300 shadow-[0_0_12px_rgba(110,231,183,.7)]" />
              </div>
              <select
                value={workspaceId}
                disabled={switching}
                onChange={(event) => switchWorkspace(event.target.value)}
                className="mt-1.5 w-full appearance-none rounded-lg bg-transparent pr-5 text-sm font-semibold text-white outline-none focus-visible:ring-2 focus-visible:ring-violet-300/70"
              >
                {workspaces.map((workspace) => (
                  <option key={workspace.id} value={workspace.id} className="bg-[#11131a] text-white">{workspace.name}</option>
                ))}
              </select>
              <p className="mt-1 text-[10px] text-white/35">{switching ? "Switching workspace…" : "Active workspace"}</p>
            </div>
          </div>

          <nav className="bm-scrollbar flex-1 overflow-y-auto px-3.5 pb-5">
            <NavGroup>
              <SectionLabel>Workspace</SectionLabel>
              <div className="mt-2">
              {mainNavigation.map((item) => (
                <NavItem key={item.href} {...item} active={isActive(pathname, item.href)} />
              ))}
              </div>
            </NavGroup>

            <div className="mt-8">
              <div className="flex items-center justify-between px-2">
                <SectionLabel>Connected</SectionLabel>
                <Link href="/dashboard/social-accounts" className="text-[10px] font-semibold text-white/35 hover:text-white/70">Manage</Link>
              </div>
              <div className="mt-2 space-y-1">
                {accounts.length ? accounts.slice(0, 5).map((account) => (
                  <Link key={account.id} href="/dashboard/social-accounts" className="group flex items-center gap-2.5 rounded-xl border border-transparent px-2.5 py-2 text-sm text-white/55 transition hover:border-white/[0.06] hover:bg-white/[0.045] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-300/80">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/[0.08] bg-white/[0.035] text-[10px] font-bold text-white/80 transition group-hover:border-white/15">{platformMark(account.platform)}</span>
                    <span className="min-w-0">
                      <span className="block truncate text-xs font-medium">{account.account_name || account.username || platformLabel(account.platform)}</span>
                      <span className="block truncate text-[10px] text-white/30">{platformLabel(account.platform)}</span>
                    </span>
                  </Link>
                )) : (
                  <Link href="/dashboard/social-accounts" className="block rounded-xl border border-dashed border-white/10 px-3 py-3 text-xs leading-5 text-white/35 hover:border-white/20 hover:text-white/55">
                    Connect your first channel to activate publishing.
                  </Link>
                )}
              </div>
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

          <div className="border-t border-white/[0.07] bg-black/10 p-3.5">
            <div className="flex items-center gap-3 rounded-2xl border border-white/[0.06] bg-white/[0.03] p-2.5">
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
          <header className="sticky top-0 z-30 border-b border-white/[0.07] bg-[#08090c]/78 shadow-[0_8px_32px_rgba(0,0,0,.16)] backdrop-blur-2xl">
            <div className="flex h-[68px] items-center gap-4 px-4 sm:px-6 lg:px-8">
              <button type="button" onClick={() => setMobileOpen(true)} className="rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-sm text-white/70 transition hover:bg-white/[0.08] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-300/80 lg:hidden">☰</button>
              <div className="hidden min-w-0 items-center gap-3 lg:flex">
                <span className="text-xs text-white/30">Workspace</span>
                <span className="h-1 w-1 rounded-full bg-white/20" />
                <span className="max-w-[260px] truncate text-sm font-medium text-white/80">{workspaceName}</span>
              </div>
              <div className="mx-auto hidden w-full max-w-[560px] items-center rounded-2xl border border-white/[0.09] bg-white/[0.035] px-4 py-2.5 text-sm text-white/35 shadow-[inset_0_1px_0_rgba(255,255,255,.03)] transition hover:border-white/[0.14] hover:bg-white/[0.05] lg:flex">
                <span className="mr-3 text-white/45">⌕</span>
                Search content, brands, or insights…
                <span className="ml-auto rounded-md border border-white/10 px-1.5 py-0.5 text-[9px] text-white/25">⌘ K</span>
              </div>
              <div className="ml-auto flex items-center gap-2.5">
                <div className="bm-theme-control hidden sm:block">
                  <button
                    type="button"
                    aria-haspopup="menu"
                    aria-expanded={themeOpen}
                    onClick={() => setThemeOpen((open) => !open)}
                    className="rounded-xl border border-white/10 bg-white/[0.035] px-3 py-2 text-sm text-white/60 hover:border-white/15 hover:bg-white/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-300/80"
                    title="Change appearance"
                  >
                    ◐ <span className="ml-1 hidden md:inline">{theme[0].toUpperCase() + theme.slice(1)}</span>
                  </button>
                  {themeOpen && (
                    <div className="bm-theme-menu" role="menu" aria-label="Appearance">
                      {(["aurora", "obsidian", "pearl", "neon"] as const).map((option) => (
                        <button
                          key={option}
                          type="button"
                          role="menuitem"
                          data-active={theme === option}
                          onClick={() => selectTheme(option)}
                          className="bm-theme-option"
                        >
                          <span className="bm-theme-dot" />
                          {option[0].toUpperCase() + option.slice(1)}
                          {theme === option && <span className="ml-auto">✓</span>}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <button type="button" className="hidden rounded-xl border border-white/10 bg-white/[0.035] px-3 py-2 text-sm text-white/55 transition hover:border-white/15 hover:bg-white/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-300/80 sm:block">⌁</button>
                <Link href="/dashboard/content-studio" className="rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-zinc-950 shadow-[0_8px_30px_rgba(255,255,255,.08)] transition hover:-translate-y-0.5 hover:bg-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-300 focus-visible:ring-offset-2 focus-visible:ring-offset-[#08090c]">
                  + Create
                </Link>
              </div>
            </div>
          </header>

          <main className="min-h-[calc(100vh-4.25rem)]">{children}</main>
        </div>
      </div>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button aria-label="Close navigation" onClick={closeMobile} className="absolute inset-0 bg-black/75 backdrop-blur-md" />
          <aside className="relative flex h-full w-[min(88vw,340px)] flex-col border-r border-white/10 bg-[#0a0b0f] shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/[0.07] px-5 py-5">
              <div>
                <p className="text-lg font-bold">BrandMind</p>
                <select value={workspaceId} disabled={switching} onChange={(event) => switchWorkspace(event.target.value)} className="mt-1 max-w-[220px] rounded-lg bg-transparent text-xs font-semibold text-white/55 outline-none focus-visible:ring-2 focus-visible:ring-violet-300/70">
                  {workspaces.map((workspace) => <option key={workspace.id} value={workspace.id} className="bg-[#11131a] text-white">{workspace.name}</option>)}
                </select>
              </div>
              <button type="button" onClick={closeMobile} className="rounded-xl border border-white/10 px-3 py-2 text-white/60">×</button>
            </div>
            <nav className="bm-scrollbar flex-1 overflow-y-auto px-4 py-5">
              <NavGroup>{mainNavigation.map((item) => <NavItem key={item.href} {...item} active={isActive(pathname, item.href)} onClick={closeMobile} />)}</NavGroup>
              <div className="mt-7"><SectionLabel>Connected</SectionLabel><div className="mt-2 space-y-1">{accounts.slice(0,5).map((account) => <Link key={account.id} href="/dashboard/social-accounts" onClick={closeMobile} className="flex items-center gap-2.5 rounded-xl px-2.5 py-2.5 text-sm text-white/55 hover:bg-white/[0.05]"><span className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/10 text-[10px] font-bold">{platformMark(account.platform)}</span><span className="truncate">{account.account_name || account.username || platformLabel(account.platform)}</span></Link>)}{!accounts.length && <Link href="/dashboard/social-accounts" onClick={closeMobile} className="block rounded-xl border border-dashed border-white/10 px-3 py-3 text-xs text-white/35">Connect your first channel.</Link>}</div></div>
              <div className="mt-7"><SectionLabel>Workspace</SectionLabel><div className="mt-2 space-y-1">{workspaceNavigation.map((item) => <NavItem key={item.href} {...item} active={isActive(pathname, item.href)} compact onClick={closeMobile} />)}</div></div>
            </nav>
            <div className="border-t border-white/[0.07] p-4"><p className="truncate text-xs text-white/45">{email}</p><form action="/auth/signout" method="post" className="mt-3"><button type="submit" className="w-full rounded-xl border border-white/10 px-3 py-2 text-sm font-semibold text-white/70">Sign out</button></form></div>
          </aside>
        </div>
      )}
    </div>
  );
}

function NavGroup({ children }: { children: React.ReactNode }) {
  return <div className="space-y-1">{children}</div>;
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return <p className="px-2 text-[9px] font-bold uppercase tracking-[0.2em] text-white/25">{children}</p>;
}

function NavItem({
  label,
  href,
  icon,
  active,
  compact = false,
  onClick,
}: {
  label: string;
  href: string;
  icon?: string;
  active: boolean;
  compact?: boolean;
  onClick?: () => void;
}) {
  return (
    <Link
      href={href}
      onClick={onClick}
      className={`group flex items-center gap-3 rounded-xl ${compact ? "px-2.5" : "px-3"} py-2.5 text-sm font-medium transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-300/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0a0b0f] ${active ? "bg-white/[0.09] text-white shadow-[inset_0_1px_0_rgba(255,255,255,.05)]" : "text-white/50 hover:bg-white/[0.045] hover:text-white"}`}
    >
      {icon && <span className={`flex w-5 justify-center text-sm ${active ? "text-white" : "text-white/40"}`}>{icon}</span>}
      <span>{label}</span>
      {active && <span className="ml-auto h-1.5 w-1.5 rounded-full bg-violet-300 shadow-[0_0_10px_rgba(167,139,250,.9)]" />}
    </Link>
  );
}
