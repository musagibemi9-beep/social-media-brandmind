"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const pages = [
  { href: "/dashboard/publishing/visibility", title: "Visibility", description: "Verify published destinations", icon: "◎" },
  { href: "/dashboard/publishing/recovery", title: "Recovery", description: "Review unconfirmed posts", icon: "↻" },
  { href: "/dashboard/publishing/certification", title: "Certification", description: "Inspect provider readiness", icon: "✓" },
];

export default function PublishingWorkspaceNav() {
  const pathname = usePathname();
  return (
    <nav className="bm-publishing-workspace-nav" aria-label="Publishing reliability tools">
      <div className="bm-publishing-nav-inner">
        <div className="bm-publishing-nav-context">
          <span className="bm-publishing-nav-signal" aria-hidden="true">●</span>
          <span>Publishing reliability</span>
        </div>
        <div className="bm-publishing-nav-tabs" role="list">
          {pages.map((page) => (
            <div key={page.href} role="listitem">
              <Link href={page.href} aria-current={pathname === page.href ? "page" : undefined} title={page.description}>
                <span aria-hidden="true">{page.icon}</span> {page.title}
              </Link>
            </div>
          ))}
        </div>
        <Link href="/dashboard/content" className="bm-publishing-nav-library">Library <span aria-hidden="true">↗</span></Link>
      </div>
    </nav>
  );
}
