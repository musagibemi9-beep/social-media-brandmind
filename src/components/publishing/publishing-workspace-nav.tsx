"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import AppIcon from "@/components/app-icon";

const pages = [
  { href: "/dashboard/publishing/visibility", title: "Published", description: "Published posts", icon: "globe" },
  { href: "/dashboard/publishing/recovery", title: "Needs attention", description: "Needs attention", icon: "refresh-cw" },
  { href: "/dashboard/publishing/certification", title: "Media check", description: "Media check", icon: "check-square" },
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
              <Link href={page.href} aria-current={pathname === page.href ? "page" : undefined} title={page.description} className="inline-flex items-center gap-1.5">
                <AppIcon name={page.icon} size={14} /> {page.title}
              </Link>
            </div>
          ))}
        </div>
        <Link href="/dashboard/content" className="bm-publishing-nav-library inline-flex items-center gap-1.5" title="Open Content Library"><AppIcon name="folder" size={13}/> Library</Link>
      </div>
    </nav>
  );
}
