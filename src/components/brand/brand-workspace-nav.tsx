"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

type BrandTab = {
  segment: string;
  label: string;
  description: string;
  icon: string;
};

const tabs: BrandTab[] = [
  { segment: "", label: "Overview", description: "Your brand at a glance", icon: "◈" },
  { segment: "/profile", label: "Profile", description: "Purpose and audience", icon: "▤" },
  { segment: "/identity", label: "Identity", description: "Visual direction", icon: "◐" },
  { segment: "/intelligence", label: "Website", description: "Public discovery", icon: "◎" },
  { segment: "/knowledge", label: "Knowledge", description: "Approved facts", icon: "▦" },
  { segment: "/brain-setup", label: "Brain setup", description: "Review AI analysis", icon: "✦" },
  { segment: "/brand-status", label: "Status", description: "Publishing reliability", icon: "◷" },
  { segment: "/social-accounts", label: "Accounts", description: "Connected channels", icon: "◉" },
  { segment: "/content-studio", label: "Content", description: "Brand-safe drafts", icon: "✎" },
];

export default function BrandWorkspaceNav({ brandId }: { brandId: string }) {
  const pathname = usePathname();
  const base = `/dashboard/brands/${encodeURIComponent(brandId)}`;
  return (
    <div className="bm-brand-workspace-nav-container">
      <nav className="bm-brand-workspace-nav" aria-label="Brand workspace sections">
        <Link href="/dashboard/brands" className="bm-brand-workspace-return">
          <span aria-hidden="true">←</span><span>All brands</span>
        </Link>
        <span className="bm-brand-nav-divider" aria-hidden="true" />
        <div className="bm-brand-tabs" role="list">
          {tabs.map((tab) => {
            const href = base + tab.segment;
            const active = pathname === href || pathname === href + "/";
            return (
              <div key={tab.label} role="listitem">
                <Link href={href} aria-current={active ? "page" : undefined}
                  title={tab.description} className="bm-brand-tab">
                  <span className="bm-brand-tab-icon" aria-hidden="true">{tab.icon}</span>
                  <span>{tab.label}</span>
                </Link>
              </div>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
