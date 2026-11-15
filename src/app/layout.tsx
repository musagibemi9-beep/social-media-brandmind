import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import "./brandmind-product-ui.css";
import "./brandmind-creative-home.css";
import "./brandmind-home-v4.css";
import "./brandmind-unified-theme.css";
import "./brandmind-photex-saas.css";
// Final design-system layer applies consistently to public, auth and dashboard pages.
import "./brandmind-studio-premium.css";
// Royal Pearl / Midnight tokens are deliberately the last CSS layer.
import "./brandmind-royal-studio.css";
// Phase 1 control-dock and shared component contract. Import LAST.
import "./brandmind-phase1.css";
// Phase 2 social-first core pages. Last styling layer.
import "./brandmind-phase2.css";
// Phase 3: modern calendar, library, analytics, plans and settings.
import "./brandmind-phase3.css";
// Phase 4: workspace-safe search and functional cross-page polish.
import "./brandmind-phase4.css";
// Plan Studio and AI Agent onboarding: accessibility and single-toolbar layout.
import "./brandmind-phase4-extended.css";
// Shared, accessible navigation and styling for every brand subpage.
import "./brandmind-brand-workspace.css";
// Shared Publishing reliability navigation and page styling.
import "./brandmind-publishing-workspace.css";
// Content media previews, brand-safe destination picker and reusable drafts.
import "./brandmind-content-workflow.css";
// YouTube OAuth guided setup: compact cards, readable statuses and mobile support.
import "./brandmind-youtube-onboarding.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "BrandMind — Social Intelligence & Publishing",
  description: "Create, plan, publish, and understand your social content across brands and channels with BrandMind.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
