"use client";

import Link from "next/link";
import AppIcon from "@/components/app-icon";
import { usePathname } from "next/navigation";

type BrandTab = {
  segment: string;
  label: string;
  description: string;
  icon: string;
};

const tabs: BrandTab[] = [
  { segment: "", label: "Overview", description: "Brand profile and performance", icon: "chart-no-axes-column" },
  { segment: "/profile", label: "Profile", description: "Purpose and audience", icon: "user-round" },
  { segment: "/identity", label: "Identity", description: "Visual direction", icon: "palette" },
  { segment: "/intelligence", label: "Website", description: "Public discovery", icon: "globe" },
  { segment: "/knowledge", label: "Knowledge", description: "Approved facts", icon: "book-open" },
  { segment: "/brain-setup", label: "Brain setup", description: "Review AI analysis", icon: "brain" },
  { segment: "/brand-status", label: "Status", description: "Publishing reliability", icon: "shield" },
  { segment: "/social-accounts", label: "Social accounts", description: "Connect and manage channels", icon: "users" },
  { segment: "/content-studio", label: "Content", description: "Brand-safe drafts", icon: "pencil" },
];

export default function BrandWorkspaceNav({ brandId }: { brandId: string }) {
  const pathname = usePathname();
  const base = `/dashboard/brands/${encodeURIComponent(brandId)}`;
  return (
    <div className="bm-brand-workspace-nav-container">
      <nav className="bm-brand-workspace-nav" aria-label="Brand workspace sections">
        <Link href="/dashboard/brands" className="bm-brand-workspace-return ar-brand-icon-link" title="All brands" aria-label="All brands">
          <AppIcon name="layout-grid" size={21}/>
        </Link>
        <span className="bm-brand-nav-divider" aria-hidden="true" />
        <div className="bm-brand-tabs" role="list">
          {tabs.map((tab) => {
            const href = base + tab.segment;
            const active = pathname === href || pathname === href + "/";
            return (
              <div key={tab.label} role="listitem">
                <Link href={href} aria-current={active ? "page" : undefined}
                  title={tab.label+" — "+tab.description} aria-label={tab.label} className="bm-brand-tab ar-brand-icon-link">
                  <AppIcon name={tab.icon} size={19}/>
                </Link>
              </div>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
