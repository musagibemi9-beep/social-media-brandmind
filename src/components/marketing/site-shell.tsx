import Link from "next/link";
import type { ReactNode } from "react";



export type PublicSection = "home" | "features" | "workflows" | "integrations";

function BrandMark() {
  return (
    <span className="bm-site-brand" aria-label="BrandMind">
      <span className="bm-site-brand-icon" aria-hidden="true">
        <img src="/brandmind-logo.svg" width="36" height="36" alt="" decoding="async" style={{width:"36px",height:"36px",objectFit:"contain",borderRadius:"9px"}} />
      </span>
      <span className="bm-site-brand-name">Brand<span>Mind</span><small>All your social media</small></span>
    </span>
  );
}

const nav: {href:string;label:string;id:PublicSection}[] = [{href:"/",label:"Home",id:"home"}];

export default function SiteShell({
  children,current="home",
}: {children:ReactNode;current?:PublicSection}) {
  return (
    <div className="bm-site bm-cinema-site">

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
          </nav>
          <div className="bm-site-header-cta">
            <Link href="/login" className="bm-site-header-login">Sign in</Link>
            <Link href="/signup" data-save-time className="bm-site-button bm-site-button-small">Get started</Link>
          </div>
          <details className="bm-site-mobile-nav">
            <summary aria-label="Toggle navigation"><span aria-hidden="true">☰</span><span>Menu</span></summary>
            <nav aria-label="Mobile navigation">
              {nav.map(link => <Link key={link.id} href={link.href}>{link.label}</Link>)}
              <Link href="/login">Sign in</Link>
              <Link href="/signup">Get started</Link>
            </nav>
          </details>
        </div>
      </header>
      <main id="main-content">{children}</main>
      <footer className="bm-site-footer">
        <div className="bm-site-container">
          <div className="bm-simple-footer"><Link href="/" className="bm-site-logo-link"><BrandMark /></Link><p>© {new Date().getFullYear()} BrandMind</p><nav aria-label="Footer"><Link href="/support">Support</Link><Link href="/privacy">Privacy</Link><Link href="/terms">Terms</Link></nav></div>
          <p className="bm-simple-disclaimer">Platform availability depends on account permissions.</p>
        </div>
      </footer>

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
