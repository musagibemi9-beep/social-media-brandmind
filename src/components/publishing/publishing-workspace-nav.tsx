"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const pages = [
  { href: "/dashboard/publishing/visibility", title: "Published", description: "Published posts", icon: "◎" },
  { href: "/dashboard/publishing/recovery", title: "Needs attention", description: "Needs attention", icon: "↻" },
  { href: "/dashboard/publishing/certification", title: "Media check", description: "Media check", icon: "✓" },
];

export default function PublishingWorkspaceNav() {
  const pathname = usePathname();
  return (
    <nav className="bm-publishing-workspace-nav" aria-label="Publishing">
      <div className="bm-publishing-nav-inner">
        <div className="bm-publishing-nav-context">
          <span className="bm-publishing-nav-signal" aria-hidden="true">●</span>
          <span>Publishing</span>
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
        <Link href="/dashboard/content" className="bm-publishing-nav-library">Library</Link>
      </div>
    </nav>
  );
}
