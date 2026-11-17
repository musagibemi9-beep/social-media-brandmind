import Link from "next/link";
import type { ReactNode } from "react";
import JourneyGuide from "@/components/marketing/journey-guide";


export type PublicSection = "home" | "features" | "workflows" | "integrations";

function BrandMark() {
  return (
    <span className="bm-site-brand" aria-label="BrandMind">
      <span className="bm-site-brand-icon" aria-hidden="true">
        <svg width="32" height="32" viewBox="0 0 40 40" fill="none" focusable="false">
          <path d="M9 6h13c9 0 14 5 14 12 0 5-3 9-8 11l6 5H22l-7-7V17h8c3 0 5-1 5-4s-2-4-5-4h-6v22H9z" fill="#fff" />
          <path d="M8 29l8-8 6 6-7 7c-3 2-6 0-7-2z" fill="#F39530" />
        </svg>
      </span>
      <span className="bm-site-brand-name">Brand<span>Mind</span><small>All your social media</small></span>
    </span>
  );
}

const nav: {href:string;label:string;id:PublicSection}[] = [
  { href:"/", label:"Home", id:"home" },
  { href:"/features", label:"Features", id:"features" },
  { href:"/workflows", label:"How it works", id:"workflows" },
  { href:"/integrations", label:"Integrations", id:"integrations" },
];

export default function SiteShell({
  children,current="home",
}: {children:ReactNode;current?:PublicSection}) {
  return (
    <div className="bm-site">

      <a className="bm-site-skip" href="#main-content">Skip to content</a>
      <header className="bm-site-header">
        <div className="bm-site-container bm-site-header-inner">
          <Link className="bm-site-logo-link" href="/" aria-label="BrandMind home"><BrandMark /></Link>
          <nav className="bm-site-nav" aria-label="Main navigation">
            {nav.map(link => (
              <Link key={link.id} href={link.href} aria-current={current===link.id ? "page" : undefined}>
                {link.label}
              </Link>
            ))}
            <Link href="/support">Support</Link>
          </nav>
          <div className="bm-site-header-cta">
            <Link href="/login" className="bm-site-header-login">Sign in</Link>
            <Link href="/signup" data-save-time className="bm-site-button bm-site-button-small">Start creating <span aria-hidden="true">↗</span></Link>
          </div>
          <details className="bm-site-mobile-nav">
            <summary aria-label="Toggle navigation"><span aria-hidden="true">☰</span><span>Menu</span></summary>
            <nav aria-label="Mobile navigation">
              {nav.map(link => <Link key={link.id} href={link.href}>{link.label}</Link>)}
              <Link href="/support">Support</Link>
              <Link href="/login">Sign in</Link>
              <Link href="/signup">Start creating</Link>
            </nav>
          </details>
        </div>
      </header>
      <main id="main-content">{children}</main>
      <footer className="bm-site-footer">
        <div className="bm-site-container">
          <div className="bm-site-footer-grid">
            <div className="bm-site-footer-about">
              <Link href="/" className="bm-site-logo-link"><BrandMark /></Link>
              <p>Create once. Publish across connected channels. Manage your brands in one place.</p>
            </div>
            <div className="bm-site-footer-column">
              <h2>Explore</h2>
              <Link href="/">Home</Link>
              <Link href="/features">Features</Link>
              <Link href="/workflows">How it works</Link>
              <Link href="/integrations">Integrations</Link>
            </div>
            <div className="bm-site-footer-column">
              <h2>Account</h2>
              <Link href="/signup">Create an account</Link>
              <Link href="/login">Sign in</Link>
              <Link href="/dashboard">Open app</Link>
            </div>
            <div className="bm-site-footer-column">
              <h2>Information</h2>
              <Link href="/support">Support</Link>
              <Link href="/privacy">Privacy policy</Link>
              <Link href="/terms">Terms of service</Link>
            </div>
          </div>
          <div className="bm-site-footer-bottom">
            <p>© {new Date().getFullYear()} BrandMind. Built for deliberate social growth.</p>
            <p>Social platforms and permissions may vary by account.</p>
          </div>
        </div>
      </footer>
      <JourneyGuide/>
    </div>
  );
}

export function Eyebrow({children}: {children:ReactNode}) {
  return <p className="bm-site-eyebrow"><span className="bm-site-eyebrow-dot" />{children}</p>;
}

export function BottomCTA({title="All your social media. One place.",description="Start creating, scheduling and publishing from one workspace."}: {
  title?:string; description?:string;
}) {
  return <section id="bm-start" className="bm-site-final-outer bm-cinematic-reveal">
    <div className="bm-site-container">
      <div className="bm-site-final">
        <div><p className="bm-site-final-kicker">YOUR NEXT STEP</p><h2>{title}</h2><p>{description}</p></div>
        <div className="bm-site-final-actions">
          <Link href="/signup" className="bm-site-button bm-site-button-light">Start creating <span aria-hidden="true">↗</span></Link>
          <Link href="/features" className="bm-site-inline-link bm-site-inline-light">Explore features <span aria-hidden="true">→</span></Link>
        </div>
      </div>
    </div>
  </section>;
}
