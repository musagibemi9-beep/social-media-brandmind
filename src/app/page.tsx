import type {Metadata} from "next";
import Link from "next/link";
import SiteShell from "@/components/marketing/site-shell";
import SocialPlatformIcon from "@/components/social-platform-icon";
export const metadata:Metadata={title:"BrandMind — All-in-one social media management",description:"Manage brands, create content, schedule posts and publish across connected social media accounts in one place.",alternates:{canonical:"/"}};
const networks=[["facebook","Facebook"],["instagram","Instagram"],["linkedin","LinkedIn"],["bluesky","Bluesky"]];
const features=[["01","Create","Write captions, design content and prepare posts with AI assistance."],["02","Schedule & publish","Plan ahead and publish to your connected channels."],["03","Manage brands","Keep each brand and its social accounts organized."],["04","Track performance","View available analytics and publishing results."]];
export default function Home(){return <SiteShell current="home">
<div className="bm-simple-home">
<section className="bm-public-hero bm-social-hero" aria-labelledby="home-heading"><div className="bm-site-container bm-simple-hero-inner">
<div className="bm-simple-copy"><h1 id="home-heading">All your social media.<br/>One platform.</h1><p>BrandMind is an all-in-one social media management platform for creating, scheduling and publishing content, managing brands and tracking performance.</p><div className="bm-public-actions"><Link href="/signup" className="bm-public-primary">Get started</Link><Link href="/login" className="bm-public-secondary">Sign in</Link></div></div>
<div className="bm-social-depth" role="img" aria-label="Facebook, Instagram, LinkedIn and Bluesky logos in a three-dimensional arrangement">
<div className="bm-social-depth-floor" aria-hidden="true"/>{networks.map(([id,name],i)=><div key={id} className="bm-social-depth-position" data-network={id} style={{"--i":i} as React.CSSProperties}><div className="bm-social-depth-tile"><i/><SocialPlatformIcon platform={id} size={76}/></div><span>{name}</span></div>)}
</div></div></section>
<section className="bm-simple-features bm-public-section"><div className="bm-site-container"><h2>Everything in one place.</h2><div className="bm-simple-feature-list">{features.map(([n,title,body])=><article key={n}><small>{n}</small><h3>{title}</h3><p>{body}</p></article>)}</div></div></section>
<section className="bm-simple-bottom"><div className="bm-site-container"><h2>Less switching. More creating.</h2><Link href="/signup" className="bm-public-primary">Get started</Link></div></section>
</div></SiteShell>}
