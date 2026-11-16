import type { Metadata } from "next";
import Link from "next/link";
import SiteShell, { BottomCTA, Eyebrow } from "@/components/marketing/site-shell";
import WorkspacePreview from "@/components/marketing/workspace-preview";
import FluidCursorCanvas from "@/components/marketing/fluid-cursor-canvas";

export const metadata:Metadata = {
  title:"BrandMind — Plan, Create & Publish Social Content",
  description:"Keep brand knowledge, content ideas, social accounts, scheduling and publishing together in one organized BrandMind workspace.",
  alternates:{canonical:"/"},
};

const valueCards = [
  {number:"01",short:"BRAND INTELLIGENCE",title:"Start with your brand",desc:"Give your team a consistent source for brand voice, identity, audience and approved knowledge.",href:"/features#brand"},
  {number:"02",short:"CONTENT WORKFLOW",title:"Create and organize",desc:"Turn scattered ideas into editable content and structured campaigns before they reach the calendar.",href:"/features#content"},
  {number:"03",short:"PUBLISHING",title:"Know what goes out",desc:"Select your connected destinations, schedule content and inspect delivery status from one place.",href:"/features#publishing"},
  {number:"04",short:"REVIEW",title:"Improve the next post",desc:"Use available platform insights and publishing checks to make more informed content decisions.",href:"/features#insights"},
];

const process = [
  {step:"01",title:"Set up your brand",detail:"Create a workspace and define the brand you manage."},
  {step:"02",title:"Prepare your content",detail:"Build drafts and campaigns with the right audience in mind."},
  {step:"03",title:"Choose your channels",detail:"Connect eligible accounts and select specific destinations."},
  {step:"04",title:"Schedule and review",detail:"Plan ahead, publish when authorized, and check the outcome."},
];

export default function Home() {
  return <SiteShell current="home">
    <section className="bm-site-hero">
      <div className="bm-site-hero-glow bm-site-hero-glow-one" aria-hidden="true"/>
      <div className="bm-site-hero-glow bm-site-hero-glow-two" aria-hidden="true"/>
      <div className="bm-site-hero-gridlines" aria-hidden="true"/>
      <FluidCursorCanvas/>
      <div className="bm-site-container bm-site-hero-grid">
        <div className="bm-site-hero-copy">
          <Eyebrow>BRANDMIND · SOCIAL WORKSPACE</Eyebrow>
          <h1>Your content deserves <span>a smarter universe.</span></h1>
          <p className="bm-site-hero-lead">One command center for brands, ideas, content and publishing. Plan with intention, create with context, and manage every authorized channel.</p>
          <div className="bm-site-actions">
            <Link href="/signup" className="bm-site-button">Build your workspace <span aria-hidden="true">↗</span></Link>
            <Link href="/workflows" className="bm-site-button bm-site-button-outline">See how it works <span aria-hidden="true">→</span></Link>
          </div>
          <div className="bm-site-benefit-line"><span>✓ Brand-aware planning</span><span>✓ Connected social accounts</span><span>✓ Publishing visibility</span></div>
        </div>
        <div className="bm-cinematic-product"><WorkspacePreview /></div>
      </div>
      <div className="bm-site-container">
        <div className="bm-site-channel-strip">
          <div><strong>Different channels.</strong><span>One publishing workspace.</span></div>
          <div className="bm-site-channel-names" aria-label="Social platform integration examples">
            <span>Facebook</span><span>Instagram</span><span>LinkedIn</span><span>Bluesky</span><span>More</span>
          </div>
          <Link href="/integrations">See connectivity <span aria-hidden="true">↗</span></Link>
        </div>
      </div>
    </section>

    <section className="bm-site-section bm-site-advantages bm-cinematic-reveal">
      <div className="bm-site-container">
        <div className="bm-site-section-header bm-site-section-header-split">
          <div><Eyebrow>ONE CONNECTED PROCESS</Eyebrow><h2>Built for the work behind every post.</h2></div>
          <p>From managing one brand to working across several, BrandMind helps keep the details organized without creating another complicated workflow.</p>
        </div>
        <div className="bm-site-value-grid">
          {valueCards.map(card => <Link href={card.href} className="bm-site-value-card" key={card.number}>
            <span className="bm-site-card-top"><span>{card.short}</span><span aria-hidden="true">↗</span></span>
            <span className="bm-site-value-index">{card.number}</span>
            <h3>{card.title}</h3><p>{card.desc}</p>
          </Link>)}
        </div>
      </div>
    </section>

    <section className="bm-site-section bm-site-method-section bm-cinematic-reveal">
      <div className="bm-site-container bm-site-method-layout">
        <div className="bm-site-method-intro">
          <Eyebrow>HOW IT WORKS</Eyebrow><h2>One clear path from idea to impact.</h2>
          <p>Give each post a purpose, a destination and a place in your plan. BrandMind keeps the essential steps visible.</p>
          <Link href="/workflows" className="bm-site-inline-link">Explore the workflow <span aria-hidden="true">↗</span></Link>
        </div>
        <div className="bm-site-step-grid">{process.map(item=><div className="bm-site-step" key={item.step}>
          <span>{item.step}</span><div><h3>{item.title}</h3><p>{item.detail}</p></div>
        </div>)}</div>
      </div>
    </section>

    <section className="bm-site-section bm-cinematic-reveal">
      <div className="bm-site-container bm-site-connect-layout">
        <div className="bm-site-connect-preview">
          <div className="bm-site-connect-card">
            <p className="bm-site-mini-label">YOUR CHANNELS</p>
            <h3>Choose where to show up.</h3>
            <div className="bm-site-connect-list">
              <div><span className="bm-site-connect-icon bm-site-connect-facebook">f</span><span><strong>Facebook</strong><small>Pages</small></span><span className="bm-site-connect-tick">✓</span></div>
              <div><span className="bm-site-connect-icon bm-site-connect-instagram">◎</span><span><strong>Instagram</strong><small>Professional accounts</small></span><span className="bm-site-connect-tick">✓</span></div>
              <div><span className="bm-site-connect-icon bm-site-connect-linkedin">in</span><span><strong>LinkedIn</strong><small>Personal profiles</small></span><span className="bm-site-connect-tick">✓</span></div>
              <div><span className="bm-site-connect-icon bm-site-connect-bluesky">✦</span><span><strong>Bluesky</strong><small>Posts and images</small></span><span className="bm-site-connect-tick">✓</span></div>
            </div>
            <p className="bm-site-connect-disclaimer">Illustrative list. Connection permissions depend on each provider and account.</p>
          </div>
        </div>
        <div className="bm-site-connect-content">
          <Eyebrow>ONE PLACE. MANY CHANNELS.</Eyebrow>
          <h2>Your channels shouldn't feel like separate jobs.</h2>
          <p>Connect eligible profiles, choose destinations post by post and keep publication status visible. Some advanced integrations require provider approval or additional setup.</p>
          <Link className="bm-site-button bm-site-button-outline" href="/integrations">Explore social integrations <span aria-hidden="true">↗</span></Link>
        </div>
      </div>
    </section>
    <BottomCTA />
  </SiteShell>;
}
