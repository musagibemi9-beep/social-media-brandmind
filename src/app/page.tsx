import type {Metadata} from "next";
import Link from "next/link";
import SiteShell from "@/components/marketing/site-shell";
import Social3D from "@/components/marketing/social-3d";
export const metadata:Metadata={title:"BrandMind — All-in-one social media management",description:"Manage brands, create content, schedule posts and publish across connected social media accounts in one place.",alternates:{canonical:"/"}};
const features=[["01","Create","Write captions, design content and prepare posts with AI assistance."],["02","Schedule & publish","Plan ahead and publish to your connected channels."],["03","Manage brands","Keep each brand and its social accounts organized."],["04","Track performance","View available analytics and publishing results."]];
export default function Home(){return <SiteShell current="home">
<div className="bm-simple-home bm-zoho-inspired">
<section className="bm-public-hero bm-social-hero" aria-labelledby="home-heading"><div className="bm-site-container bm-simple-hero-inner">
<div className="bm-simple-copy"><p className="bm-home-product-label">BrandMind</p><h1 id="home-heading">All-in-one social media management.</h1><p>Create, schedule and publish content, manage your brands and track performance from one platform.</p><div className="bm-public-actions"><Link href="/signup" className="bm-public-primary">Get started</Link><Link href="/login" className="bm-public-secondary">Sign in</Link></div></div>
<div className="bm-home-product-visual"><Social3D/><div className="bm-home-visual-caption"><span>One workspace.</span><span>Multiple channels.</span></div></div></div></section>
<section className="bm-simple-features bm-public-section"><div className="bm-site-container"><h2>Everything you need to manage your social media.</h2><div className="bm-simple-feature-list">{features.map(([n,title,body])=><article key={n}><small>{n}</small><h3>{title}</h3><p>{body}</p></article>)}</div></div></section>
<section className="bm-simple-bottom"><div className="bm-site-container"><h2>Ready to get started?</h2><Link href="/signup" className="bm-public-primary">Get started</Link></div></section>
</div></SiteShell>}
