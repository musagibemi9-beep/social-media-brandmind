import type { ReactNode } from "react";
import PublishingWorkspaceNav from "@/components/publishing/publishing-workspace-nav";

export default function PublishingReliabilityLayout({ children }: { children: ReactNode }) {
  return <div className="bm-publishing-workspace">
    <PublishingWorkspaceNav />
    {children}
  </div>;
}
