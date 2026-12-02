import type { Metadata } from "next";
import { Geist, Geist_Mono, Manrope, Roboto } from "next/font/google";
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
// Public marketing styles are scoped to .bm-site; authenticated UI is untouched.
import "./brandmind-marketing-site.css";
// Last public/auth design layer: ARSTARCOM cinema, not Photex.
import "./brandmind-cinematic.css";
import "./brandmind-social-story.css";
import "./brandmind-workspace-cleanup.css";
// Correct contrast in Connect Channel and its network picker, without modifying other page layouts.
import "./brandmind-connection-contrast.css";
// Homepage-only cinematic visual system. Loaded last to preserve its scoped overrides.
import "./brandmind-cinema-home.css";
import "./arstarcom-auth.css";
import "./arstarcom-workspace.css";
import "./arstarcom-brand-system.css";
import "./arstarcom-card-workspaces.css";
import "./spatial-surfaces.css";
import "./arstarcom-product-foundation.css";
import "./arstarcom-system-refinement.css";
import PublicMotion from "@/components/marketing/public-motion";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const manrope = Manrope({ subsets: ["latin"], variable: "--font-arstar-heading", display: "swap" });
const roboto = Roboto({ subsets: ["latin"], variable: "--font-arstar-body", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL("https://arstarcom.vercel.app"),
  title: {
    default: "ARSTARCOM | All in one social media",
    template: "%s",
  },
  description: "Plan, create and publish social content in a connected ARSTARCOM workspace, with brand intelligence, scheduling and publishing visibility.",
  icons: {
    icon: [{ url: "/brandmind-logo.svg", type: "image/svg+xml", sizes: "any" }],
    shortcut: [{ url: "/brandmind-logo.svg", type: "image/svg+xml" }],
    apple: [{ url: "/brandmind-logo.svg" }],
  },
  openGraph: {
    type: "website",
    siteName: "ARSTARCOM",
    title: "ARSTARCOM | All in one social media",
    description: "Bring your brands, ideas, calendar and publishing into one organized workspace.",
    url: "https://arstarcom.vercel.app/",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} ${manrope.variable} ${roboto.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}<PublicMotion/></body>
    </html>
  );
}
