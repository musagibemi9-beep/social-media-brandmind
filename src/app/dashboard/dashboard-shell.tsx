"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { useRouter } from "next/navigation";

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
  { label: "Create", href: "/dashboard/content-studio", icon: "+" },
  { label: "Publish", href: "/dashboard/content", icon: "▣" },
  { label: "Insights", href: "/dashboard/analytics", icon: "◒" },
];

const publishNavigation = [
  { label: "Content Library", href: "/dashboard/content" },
  { label: "Calendar", href: "/dashboard/calendar" },
];

const workspaceNavigation = [
  { label: "Brands", href: "/dashboard/brands" },
  { label: "Social Accounts", href: "/dashboard/social-accounts" },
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
    <div className="min-h-screen bg-[#f7f7f8] text-zinc-950">
      <div className="flex min-h-screen">
        <aside className="hidden w-[276px] shrink-0 border-r border-zinc-200 bg-white lg:flex lg:flex-col">
          <div className="border-b border-zinc-200 px-5 py-4">
            <Link href="/dashboard" className="block">
              <div className="flex items-center gap-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-zinc-950 text-sm font-black text-white shadow-sm">B</span>
                <span>
                  <p className="text-[17px] font-black tracking-tight">BrandMind</p>
                  <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-zinc-400">Social OS</p>
                </span>
              </div>
            </Link>
          </div>

          <div className="border-b border-zinc-100 px-3 py-3">
            <div className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2.5">
              <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-zinc-400">Workspace</p>
              <select value={workspaceId} disabled={switching} onChange={(event) => switchWorkspace(event.target.value)} className="mt-1 w-full bg-transparent text-sm font-semibold outline-none">
                {workspaces.map((workspace) => <option key={workspace.id} value={workspace.id}>{workspace.name}</option>)}
              </select>
            </div>
          </div>

          <nav className="flex-1 overflow-y-auto px-3 py-4">
            <NavGroup>
              {mainNavigation.map((item) => (
                <NavItem key={item.href} {...item} active={isActive(pathname, item.href)} />
              ))}
            </NavGroup>

            <div className="mt-6">
              <SectionLabel>Publish</SectionLabel>
              <div className="mt-1 space-y-1">
                {publishNavigation.map((item) => (
                  <NavItem key={item.href} {...item} active={isActive(pathname, item.href)} compact />
                ))}
              </div>
            </div>

            <div className="mt-6">
              <div className="flex items-center justify-between px-2">
                <SectionLabel>Channels</SectionLabel>
                <Link href="/dashboard/social-accounts" className="text-[11px] font-semibold text-zinc-400 hover:text-zinc-900">
                  Manage
                </Link>
              </div>
              <div className="mt-2 space-y-1">
                {accounts.length ? accounts.slice(0, 10).map((account) => (
                  <Link
                    key={account.id}
                    href="/dashboard/social-accounts"
                    className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950"
                  >
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-zinc-200 bg-white text-[11px] font-bold">
                      {platformMark(account.platform)}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{account.account_name || account.username || platformLabel(account.platform)}</span>
                      <span className="block truncate text-[11px] text-zinc-400">{platformLabel(account.platform)}</span>
                    </span>
                  </Link>
                )) : (
                  <Link href="/dashboard/social-accounts" className="block rounded-lg border border-dashed border-zinc-300 px-3 py-3 text-xs leading-5 text-zinc-500 hover:border-zinc-400 hover:text-zinc-700">
                    No channels connected yet. Connect your first channel.
                  </Link>
                )}
              </div>
              <Link href="/dashboard/social-accounts" className="mt-2 block px-2.5 text-xs font-semibold text-zinc-500 hover:text-zinc-950">
                + Connect more channels
              </Link>
            </div>

            <div className="mt-6">
              <SectionLabel>Workspace</SectionLabel>
              <div className="mt-1 space-y-1">
                {workspaceNavigation.map((item) => (
                  <NavItem key={item.href} {...item} active={isActive(pathname, item.href)} compact />
                ))}
              </div>
            </div>
          </nav>

          <div className="border-t border-zinc-200 p-3">
            <div className="flex items-center gap-3 rounded-xl px-2 py-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-zinc-950 text-xs font-bold text-white">
                {(email[0] || "A").toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-medium text-zinc-700">{email}</p>
                <p className="text-[11px] text-zinc-400">Account</p>
              </div>
              <form action="/auth/signout" method="post">
                <button type="submit" className="text-xs font-semibold text-zinc-400 hover:text-zinc-900" title="Sign out">
                  ↪
                </button>
              </form>
            </div>
          </div>
        </aside>

        <div className="min-w-0 flex-1">
          <header className="sticky top-0 z-30 border-b border-zinc-200 bg-white/95 shadow-[0_1px_8px_rgba(0,0,0,0.03)] backdrop-blur lg:hidden">
            <div className="flex h-16 items-center justify-between gap-3 px-4">
              <div className="min-w-0">
                <Link href="/dashboard" className="text-base font-black tracking-tight">BrandMind</Link>
                <p className="truncate text-[11px] text-zinc-500">{workspaceName}</p>
              </div>
              <div className="flex items-center gap-2">
                <Link href="/dashboard/content-studio" className="rounded-lg bg-zinc-950 px-3 py-2 text-xs font-bold text-white shadow-sm">
                  + Create
                </Link>
                <button
                  type="button"
                  aria-label="Open navigation"
                  onClick={() => setMobileOpen(true)}
                  className="rounded-lg border border-zinc-200 px-3 py-2 text-sm font-semibold"
                >
                  ☰
                </button>
              </div>
            </div>
          </header>

          <header className="hidden h-16 items-center justify-between border-b border-zinc-200 bg-white/95 px-6 shadow-[0_1px_8px_rgba(0,0,0,0.03)] lg:flex">
            <div className="min-w-0">
              <p className="text-xs font-medium text-zinc-400">Workspace</p>
              <p className="truncate text-sm font-semibold">{workspaceName}</p>
            </div>
            <Link href="/dashboard/content-studio" className="rounded-lg bg-zinc-950 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:-translate-y-0.5 hover:bg-zinc-800">
              + Create
            </Link>
          </header>

          <main className="min-h-[calc(100vh-4rem)]">{children}</main>
        </div>
      </div>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button aria-label="Close navigation" onClick={closeMobile} className="absolute inset-0 bg-black/30" />
          <aside className="relative flex h-full w-[min(86vw,320px)] flex-col bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-5">
              <div>
                <p className="text-lg font-black tracking-tight">BrandMind</p>
                <select value={workspaceId} disabled={switching} onChange={(event) => switchWorkspace(event.target.value)} className="mt-1 max-w-[220px] bg-transparent text-xs font-semibold text-zinc-500 outline-none">
                  {workspaces.map((workspace) => <option key={workspace.id} value={workspace.id}>{workspace.name}</option>)}
                </select>
              </div>
              <button type="button" onClick={closeMobile} className="rounded-lg border border-zinc-200 px-3 py-2 text-sm">×</button>
            </div>

            <nav className="flex-1 overflow-y-auto px-3 py-4">
              <NavGroup>
                {mainNavigation.map((item) => (
                  <NavItem key={item.href} {...item} active={isActive(pathname, item.href)} onClick={closeMobile} />
                ))}
              </NavGroup>
              <div className="mt-6">
                <SectionLabel>Publish</SectionLabel>
                <div className="mt-1 space-y-1">
                  {publishNavigation.map((item) => (
                    <NavItem key={item.href} {...item} active={isActive(pathname, item.href)} compact onClick={closeMobile} />
                  ))}
                </div>
              </div>
              <div className="mt-6">
                <SectionLabel>Channels</SectionLabel>
                <div className="mt-2 space-y-1">
                  {accounts.length ? accounts.slice(0, 10).map((account) => (
                    <Link key={account.id} href="/dashboard/social-accounts" onClick={closeMobile} className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-zinc-600 hover:bg-zinc-100">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-zinc-200 text-[11px] font-bold">{platformMark(account.platform)}</span>
                      <span className="truncate">{account.account_name || account.username || platformLabel(account.platform)}</span>
                    </Link>
                  )) : (
                    <Link href="/dashboard/social-accounts" onClick={closeMobile} className="block rounded-lg border border-dashed border-zinc-300 px-3 py-3 text-xs text-zinc-500">
                      Connect your first channel
                    </Link>
                  )}
                </div>
                <Link href="/dashboard/social-accounts" onClick={closeMobile} className="mt-2 block px-2.5 text-xs font-semibold text-zinc-500">
                  + Connect more channels
                </Link>
              </div>
              <div className="mt-6">
                <SectionLabel>Workspace</SectionLabel>
                <div className="mt-1 space-y-1">
                  {workspaceNavigation.map((item) => (
                    <NavItem key={item.href} {...item} active={isActive(pathname, item.href)} compact onClick={closeMobile} />
                  ))}
                </div>
              </div>
            </nav>

            <div className="border-t border-zinc-200 p-4">
              <p className="truncate text-xs text-zinc-500">{email}</p>
              <form action="/auth/signout" method="post" className="mt-3">
                <button type="submit" className="w-full rounded-lg border border-zinc-200 px-3 py-2 text-sm font-semibold">
                  Sign out
                </button>
              </form>
            </div>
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
  return <p className="px-2 text-[10px] font-bold uppercase tracking-[0.14em] text-zinc-400">{children}</p>;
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
      className={`flex items-center gap-3 rounded-lg ${compact ? "px-2.5" : "px-3"} py-2.5 text-sm font-semibold transition ${active ? "bg-zinc-100 text-zinc-950" : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950"}`}
    >
      {icon && <span className="flex w-5 justify-center text-sm">{icon}</span>}
      <span>{label}</span>
    </Link>
  );
}
