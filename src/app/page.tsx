import type {Metadata} from "next";
import Link from "next/link";
import SiteShell,{BottomCTA} from "@/components/marketing/site-shell";
import {SocialStrip} from "@/components/marketing/social-story";
import SocialPlatformIcon from "@/components/social-platform-icon";
export const metadata:Metadata={title:"BrandMind — Social media management",description:"Plan, create and publish content across your connected social channels.",alternates:{canonical:"/"}};
const features=[
["publishing","Publish across channels","Write a post, choose your destinations and publish supported content from one place."],
["calendar","Plan your content","Organize campaigns and schedule posts with a shared publishing calendar."],
["content","Create with AI","Draft captions and ideas using your brand context. Review before publishing."],
["brand","Manage multiple brands","Keep each brand's accounts, content and identity separate."]
];
export default function Home(){return <SiteShell current="home">
<div className="bm-public-editorial">
<section id="bm-post-once" className="bm-public-hero"><div className="bm-site-container bm-public-hero-inner">
<div><p className="bm-public-kicker">SOCIAL MEDIA MANAGEMENT</p><h1>Manage social media.<br/>Make time for better content.</h1><p className="bm-public-lead">Plan, create, schedule and publish across connected channels. Manage all your brands without switching between apps.</p><div className="bm-public-actions"><Link href="/signup" className="bm-public-primary">Get started</Link><Link href="/workflows" className="bm-public-secondary">See how it works</Link></div><SocialStrip/></div>
<div className="bm-public-sample" aria-label="Illustrative BrandMind publishing workspace"><div className="bm-public-sample-title"><strong>BrandMind</strong><small>Product illustration</small></div><div className="bm-public-sample-body"><aside><b>Home</b><span>Posts</span><span>Calendar</span><span>Accounts</span><span>Analytics</span></aside><div><div className="bm-public-sample-heading"><strong>Publishing calendar</strong><span>+ New post</span></div><div className="bm-public-sample-days">{["Mon","Tue","Wed","Thu","Fri","Sat","Sun"].map(d=><span key={d}>{d}</span>)}</div><div className="bm-public-sample-grid">{Array.from({length:21},(_,i)=><div key={i}><small>{i+1}</small>{[0,2,4,7,9,11,14,16,18].includes(i)&&<span><SocialPlatformIcon platform={["facebook","instagram","linkedin"][i%3]} size={12}/> {["Campaign","Brand story","Update"][i%3]}</span>}</div>)}</div><p>Sample schedule · no real publishing activity</p></div></div></div>
</div></section>
<section className="bm-public-section"><div className="bm-site-container"><h2>Everything you need to manage your channels</h2><div className="bm-public-feature-grid">{features.map(([id,title,body])=><Link href={"/features#"+id} key={id}><h3>{title}</h3><p>{body}</p><span>Learn more →</span></Link>)}</div></div></section>
<section id="bm-create-ai" className="bm-public-section bm-public-muted"><div className="bm-site-container bm-public-split"><div><h2>AI assistance, with you in control</h2><p>Prepare captions and campaign ideas using a connected AI assistant. Review and authorize supported publishing actions.</p><small>AI availability depends on your integration, permissions and plan. Public ChatGPT plugin approval is pending.</small></div><div className="bm-public-steps"><span>1. Draft content</span><span>2. Review and approve</span><span>3. Schedule or publish</span></div></div></section>
<section id="bm-plan-ahead" className="bm-public-section"><div className="bm-site-container bm-public-split"><div><h2>Plan ahead and stay consistent</h2><p>Organize a month of posts or a longer campaign in one calendar.</p></div><Link href="/workflows" className="bm-public-secondary">Explore publishing workflows →</Link></div></section>
<section id="bm-many-brands" className="bm-public-section bm-public-muted"><div className="bm-site-container"><h2>Built for creators, businesses and agencies</h2><div className="bm-public-audiences">{[["Creators","Organize your personal brand."],["Businesses","Keep your marketing consistent."],["Agencies","Manage each client in a separate brand space."]].map(([title,body])=><div key={title}><h3>{title}</h3><p>{body}</p></div>)}</div></div></section>
<BottomCTA title="Bring your social media together." description="Set up a BrandMind account and connect your social channels."/>
</div></SiteShell>}
