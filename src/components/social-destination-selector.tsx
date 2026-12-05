"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, useCallback, useMemo } from "react";
import AppIcon from "@/components/app-icon";
import SocialPlatformIcon from "@/components/social-platform-icon";
import type { ProviderCapability } from "@/lib/social/provider-capabilities";

type Account = {
  id: string;
  brand_id: string;
  platform: string;
  account_name: string | null;
  username: string | null;
  status: string;
};

type PlatformGroup = {
  platform: string;
  label: string;
  accounts: Account[];
};

const ALL_PLATFORMS: PlatformGroup[] = [
  { platform: "facebook", label: "Facebook", accounts: [] },
  { platform: "instagram", label: "Instagram", accounts: [] },
  { platform: "linkedin", label: "LinkedIn", accounts: [] },
  { platform: "tiktok", label: "TikTok", accounts: [] },
  { platform: "x", label: "X", accounts: [] },
  { platform: "pinterest", label: "Pinterest", accounts: [] },
  { platform: "youtube", label: "YouTube", accounts: [] },
  { platform: "threads", label: "Threads", accounts: [] },
  { platform: "bluesky", label: "Bluesky", accounts: [] },
];

type SocialDestinationSelectorProps = {
  brandId: string;
  accounts: Account[];
  onDestinationChange?: (selectedAccountIds: string[]) => void;
  providerCapabilities?: Record<string, ProviderCapability>;
};

export default function SocialDestinationSelector({
  brandId,
  accounts,
  onDestinationChange,
  providerCapabilities,
}: SocialDestinationSelectorProps) {
  const capMap = useMemo(
    () => providerCapabilities ?? {},
    [providerCapabilities]
  );
  const router = useRouter();
  const searchParams = useSearchParams();
  const [selected, setSelected] = useState<string[]>([]);

  const byPlatform = useMemo(() => {
    const map = new Map<string, PlatformGroup>();
    for (const p of ALL_PLATFORMS) map.set(p.platform, { ...p, accounts: [] });
    for (const acc of accounts ?? []) {
      const g = map.get(acc.platform);
      if (g) g.accounts.push(acc);
    }
    return Array.from(map.values());
  }, [accounts]);

  const handleToggle = useCallback(
    (accountId: string) => {
      setSelected((prev) => {
        const next = prev.includes(accountId) ? prev.filter((id: string) => id !== accountId) : [...prev, accountId];
        onDestinationChange?.(next);
        return next;
      });
    },
    [onDestinationChange]
  );

  const isSelected = (id: string) => selected.includes(id);

  function capabilityBadge(cap: ProviderCapability | undefined) {
    if (!cap) return null;
    const colorMap: Record<string, string> = {
      live: "bg-emerald-50 text-emerald-700 border-emerald-100",
      pilot: "bg-amber-50 text-amber-700 border-amber-100",
      requires_payment: "bg-slate-50 text-slate-700 border-slate-100",
      requires_review: "bg-orange-50 text-orange-700 border-orange-100",
      disabled: "bg-slate-100 text-slate-500 border-slate-200",
    };
    const label =
      cap.status === "live"
        ? cap.publishing
          ? "Live publishing"
          : "Connected"
        : cap.status === "pilot"
          ? "Private pilot"
          : cap.status === "requires_payment"
            ? "API tier paused"
            : cap.status === "requires_review"
              ? "Review pending"
              : "Not active";
    return (
      <span className={`ar-dest-cap-badge ${colorMap[cap.status] ?? colorMap.disabled}`}>
        {label}
      </span>
    );
  }

  const connectedPlatforms = byPlatform.filter((g) => g.accounts.length > 0);
  const unconnectedPlatforms = byPlatform.filter((g) => g.accounts.length === 0);

  return (
    <section className="ar-dest-selector" aria-label="Publishing destinations">
      <div className="ar-dest-header">
        <h2 className="ar-dest-title">Publish to</h2>
        <p className="ar-dest-subtitle">
          Select connected accounts. Click a platform box to add or remove it.
        </p>
      </div>

      <div className="ar-dest-grid">
        {connectedPlatforms.map((group) => {
          const cap = capMap[group.platform];
          return (
            <section key={group.platform} className="ar-dest-platform">
              <div className="ar-dest-platform-header">
                <h3 className="ar-dest-platform-title">{group.label}</h3>
                {capabilityBadge(cap)}
              </div>
              <div className="ar-dest-accounts">
              {group.accounts.map((acc) => {
                const sel = isSelected(acc.id);
                return (
                  <button
                    key={acc.id}
                    type="button"
                    onClick={() => handleToggle(acc.id)}
                    aria-pressed={sel}
                    className={`ar-dest-account ${sel ? "ar-dest-account-selected" : "ar-dest-account-unselected"} ${acc.status === "connected" ? "ar-dest-account-connected" : "ar-dest-account-disconnected"}`}
                  >
                    <div className="ar-dest-icon">
                      <SocialPlatformIcon platform={acc.platform} size={24} />
                    </div>
                    <div className="ar-dest-info">
                      <span className="ar-dest-name">{acc.account_name || acc.username || "Account"}</span>
                      <span className="ar-dest-username">@{acc.username || ""}</span>
                    </div>
                    {sel ? <AppIcon name="check" size={14} className="ar-dest-check" /> : null}
                  </button>
                );
              })}
            </div>
          </section>
        )})}

        {unconnectedPlatforms.length > 0 && (
          <section className="ar-dest-platform ar-dest-platform-unconnected">
            <h3 className="ar-dest-platform-title">Connect more</h3>
            <div className="ar-dest-accounts ar-dest-accounts-connect">
              {unconnectedPlatforms.map((group) => (
                <Link
                  key={group.platform}
                  href={`/dashboard/social-accounts?brandId=${encodeURIComponent(brandId)}&platform=${encodeURIComponent(group.platform)}`}
                  className="ar-dest-connect"
                  aria-label={`Connect ${group.label}`}
                >
                  <div className="ar-dest-icon ar-dest-icon-outline">
                    <SocialPlatformIcon platform={group.platform} size={24} />
                  </div>
                  <span className="ar-dest-connect-label">Connect {group.label}</span>
                  <AppIcon name="arrow-right" size={14} className="ar-dest-connect-arrow" />
                </Link>
              ))}
            </div>
          </section>
        )}
      </div>

      {selected.length > 0 && (
        <div className="ar-dest-summary">
          <span className="ar-dest-count">{selected.length} destination{selected.length === 1 ? "" : "s"} selected</span>
          <button
            type="button"
            onClick={() => {
              const params = new URLSearchParams(searchParams.toString());
              params.set("socialAccountIds", selected.join(","));
              router.push(`/dashboard/content-studio?${params.toString()}`);
            }}
            className="ar-dest-go"
          >
            Continue to Content Studio <AppIcon name="arrow-right" size={14} />
          </button>
        </div>
      )}
    </section>
  );
}
