import type { ReactNode } from "react";
import BrandWorkspaceNav from "@/components/brand/brand-workspace-nav";

export default async function BrandDetailLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ brandId: string }>;
}) {
  const { brandId } = await params;
  return (
    <div className="bm-brand-workspace-shell ar-brand-visual-shell">
      <BrandWorkspaceNav brandId={brandId} />
      {children}
    </div>
  );
}
