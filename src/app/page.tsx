import type {Metadata} from "next";
import Link from "next/link";
import SiteShell,{BottomCTA,Eyebrow} from "@/components/marketing/site-shell";
import {SocialStrip,PostingDemo,SchedulingDemo} from "@/components/marketing/social-story";
export const metadata:Metadata={title:"BrandMind — All your social media in one place",description:"Create once, publish across connected channels, manage multiple brands and schedule ahead.",alternates:{canonical:"/"}};
const benefits=[
["publishing","01","PUBLISH","Post once. Reach more.","Choose connected destinations and publish supported content without repeating every upload."],
["content","02","CREATE WITH AI","Let AI draft. You approve.","Use a connected AI assistant to prepare brand-aware posts. Review and authorize the next step."],
["calendar","03","SCHEDULE","Plan ahead. Save time.","Prepare a month of content or a year-long plan. Schedule approved posts for supported dates and destinations."],
["brand","04","MANAGE BRANDS","More brands. One place.","Keep each brand's social accounts, voice, content and calendar together, but separate from other brands."]
];
export default function Home(){return <SiteShell current="home">
<section id="bm-post-once" className="bm-site-hero bm-sales-hero">
<div className="bm-site-hero-glow bm-site-hero-glow-one" aria-hidden="true"/><div className="bm-site-hero-glow bm-site-hero-glow-two" aria-hidden="true"/><div className="bm-site-hero-gridlines" aria-hidden="true"/>
<div className="bm-site-container bm-site-hero-grid"><div className="bm-site-hero-copy">
<Eyebrow>ALL-IN-ONE SOCIAL MEDIA MANAGEMENT</Eyebrow><h1>All your social media. <span>One place.</span></h1>
<p className="bm-site-hero-lead">Stop uploading the same post over and over. Create once, publish across connected channels, and get your time back.</p>
<div className="bm-site-actions"><Link href="/signup" data-save-time className="bm-site-button">Start creating <span aria-hidden="true">↗</span></Link><Link href="/workflows" className="bm-site-button bm-site-button-outline">See how it works <span aria-hidden="true">→</span></Link></div>
<div className="bm-site-benefit-line"><span>✓ Create with AI</span><span>✓ Schedule ahead</span><span>✓ Manage multiple brands</span></div><SocialStrip/>
</div><div className="bm-cinematic-product"><PostingDemo/></div></div>
<div className="bm-site-container bm-sales-caption"><span>Less switching. More creating.</span><Link href="/integrations">Explore supported channels ↗</Link></div></section>
<section className="bm-site-section bm-site-advantages bm-cinematic-reveal"><div className="bm-site-container">
<div className="bm-site-section-header bm-site-section-header-split"><div><Eyebrow>STOP DOING THE SAME WORK TWICE</Eyebrow><h2>Spend less time posting. Do more with your day.</h2></div><p>One connected workflow for content creation, approval, publishing and scheduling.</p></div>
<div className="bm-site-value-grid">{benefits.map(([id,n,tag,title,body])=><Link href={"/features#"+id} key={id} className="bm-site-value-card"><span className="bm-site-card-top">{tag}<span>↗</span></span><span className="bm-site-value-index">{n}</span><h3>{title}</h3><p>{body}</p></Link>)}</div>
<Link href="/signup" className="bm-site-button bm-sales-section-cta">Start saving time →</Link></div></section>
<section id="bm-create-ai" className="bm-site-section bm-cinematic-reveal"><div className="bm-site-container bm-site-connect-layout">
<div className="bm-sales-ai-visual"><div className="bm-demo-top"><i/><strong>AI-assisted content</strong><small>Example</small></div><div className="bm-sales-chat"><small>YOU</small><p>Prepare next month&apos;s content for my brand.</p></div><div className="bm-sales-chat assistant"><small>AI ASSISTANT</small><p>Draft captions and a content plan for your review.</p><div className="bm-sales-lines"><i/><i/><i/></div></div><div className="bm-sales-approval">✓ <span><strong>Review &amp; approve</strong><small>You decide what goes out.</small></span></div><div className="bm-sales-flow">Draft → Approve → Schedule → Publish</div></div>
<div className="bm-site-connect-content"><Eyebrow>CREATE WITH CHATGPT</Eyebrow><h2>Let AI do the drafting. Keep the final say.</h2><p>Ask a connected AI assistant to prepare captions and campaign ideas using your brand context. Review your drafts and authorize supported scheduling and publishing actions.</p><p className="bm-sales-note">AI access depends on your integration, permissions and plan. Public ChatGPT plugin approval is pending.</p><Link href="/signup" className="bm-site-button">Start creating ↗</Link></div></div></section>
<section id="bm-plan-ahead" className="bm-site-section bm-site-method-section bm-cinematic-reveal"><div className="bm-site-container bm-site-method-layout"><div className="bm-site-method-intro"><Eyebrow>YOUR TIME BACK</Eyebrow><h2>Plan a month. Schedule ahead.</h2><p>Build monthly campaigns or a year-long content plan. Set dates for approved posts instead of visiting every app every day.</p><Link href="/workflows" className="bm-site-inline-link">See how scheduling works ↗</Link></div><SchedulingDemo/></div></section>
<section id="bm-many-brands" className="bm-site-section bm-cinematic-reveal"><div className="bm-site-container"><div className="bm-site-section-header"><Eyebrow>MADE FOR YOUR WORK</Eyebrow><h2>One creator. A team. Or many clients.</h2><p>Manage every brand you are authorized to work with, each with its own accounts and content.</p></div><div className="bm-sales-audiences">
{[["CREATORS","Create more. Post less manually.","Organize your personal brand and keep your channels active.","Start creating"],["BUSINESSES","Keep your brand consistent.","Prepare campaigns and manage your channels in one workspace.","Manage your brand"],["AGENCIES","Manage more brands, not more tabs.","Separate each client's social accounts, brand knowledge, drafts and schedules.","Set up your workspace"]].map(([tag,title,body,cta])=><article key={tag}><small>{tag}</small><h3>{title}</h3><p>{body}</p><Link href="/signup">{cta} ↗</Link></article>)}</div></div></section>
<BottomCTA title="Your time is worth more than repeated uploads." description="Create your BrandMind account and bring your connected social media into one place."/>
</SiteShell>}
