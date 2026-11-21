import type {Metadata} from "next";
import Link from "next/link";
import SiteShell from "@/components/marketing/site-shell";
import Social3D from "@/components/marketing/social-3d";

export const metadata:Metadata={
 title:"BrandMind — Create once. Manage every brand.",
 description:"Plan campaigns, create content, schedule approved posts and view supported channel performance in one organized workspace.",
 alternates:{canonical:"/"}
};
const capabilities=[
 {number:"01",eyebrow:"CREATE",title:"Go from idea to ready-to-publish.",description:"Keep captions, graphics, drafts and brand assets together instead of jumping between tools.",kind:"create"},
 {number:"02",eyebrow:"PLAN",title:"See your entire publishing week.",description:"Organize content by brand, channel and date. Know what is drafted, scheduled and waiting for approval.",kind:"plan"},
 {number:"03",eyebrow:"PUBLISH",title:"One workflow. Multiple channels.",description:"Connect eligible accounts, prepare channel-specific content and publish only when you're ready.",kind:"publish"},
 {number:"04",eyebrow:"MEASURE",title:"Understand what worked.",description:"Bring authorized platform insights into view, with unsupported metrics clearly marked as unavailable.",kind:"measure"}
] as const;
const steps=[
 {number:"01",title:"Create your workspace",text:"Keep your brands and their content separate, with an organized starting point."},
 {number:"02",title:"Connect your channels",text:"Authorize supported networks through their secure account connection flows."},
 {number:"03",title:"Plan, approve and publish",text:"Bring your team, assets and calendar into one clear publishing process."}
];
function DemoWorkspace(){
 return <div className="bm-showcase-window" aria-label="Illustrative BrandMind product workflow">
  <div className="bm-showcase-chrome"><div className="bm-showcase-dots"><i/><i/><i/></div><span>BrandMind / Workspace</span><span className="bm-showcase-window-tag">Illustrative preview</span></div>
  <div className="bm-showcase-app">
   <aside className="bm-showcase-rail" aria-hidden="true"><span className="bm-showcase-logo"><img src="/brandmind-logo.svg" alt="" width="36" height="36"/></span><span className="is-current">▦</span><span>▤</span><span>◫</span><span>◷</span></aside>
   <div className="bm-showcase-main">
    <div className="bm-showcase-heading"><div><small>YOUR WORKSPACE</small><h3>Good morning. Let’s create.</h3><p>A clearer view of everything you have planned.</p></div><div className="bm-showcase-new">+ Create post</div></div>
    <div className="bm-showcase-metrics"><span><small>CONTENT</small><strong>Drafts</strong><em>Ready to refine</em></span><span><small>CALENDAR</small><strong>Scheduled</strong><em>Across your channels</em></span><span><small>TEAM</small><strong>Approvals</strong><em>Review before publish</em></span></div>
    <div className="bm-showcase-calendar">
     <div className="bm-showcase-calendar-top"><b>Publishing calendar</b><span>Week view <i>⌄</i></span></div>
     <div className="bm-showcase-days">{["MON","TUE","WED","THU","FRI"].map((day,i)=><div key={day} className="bm-showcase-day"><span>{day}</span><strong>{String(16+i).padStart(2,"0")}</strong>{i===0?<div className="bm-demo-post bm-demo-blue"><small>09:00</small>Campaign draft</div>:i===1?<div className="bm-demo-post bm-demo-violet"><small>12:30</small>LinkedIn post</div>:i===3?<div className="bm-demo-post bm-demo-orange"><small>16:00</small>Review needed</div>:null}</div>)}</div>
    </div>
   </div>
  </div>
  <div className="bm-showcase-float bm-showcase-float-one"><span>✦</span><div><strong>Made for your next idea</strong><small>Plan → create → approve</small></div></div>
  <div className="bm-showcase-float bm-showcase-float-two"><span>✓</span><div><strong>You stay in control</strong><small>Publish with approval</small></div></div>
 </div>
}
export default function Home(){return <SiteShell current="home">
 <div className="bm-cinema-home">
  <section className="bm-cinema-hero bm-public-hero bm-social-hero" aria-labelledby="home-heading">
   <div className="bm-cinema-atmosphere" aria-hidden="true"><span className="bm-cinema-glow bm-cinema-glow-a"/><span className="bm-cinema-glow bm-cinema-glow-b"/><span className="bm-cinema-grid"/></div>
   <div className="bm-site-container bm-cinema-hero-layout">
    <div className="bm-cinema-intro"><span className="bm-cinema-pill"><i/> ONE WORKSPACE. YOUR ENTIRE SOCIAL WORKFLOW.</span><h1 id="home-heading">Create once.<br/><span>Move every brand</span><br/>forward.</h1><p>From first idea to approved post, BrandMind brings your content, calendar, connected channels and performance into one focused workspace.</p><div className="bm-cinema-cta"><Link href="/signup" className="bm-cinema-main-cta">Start creating <span aria-hidden="true">↗</span></Link><Link href="#see-brandmind" className="bm-cinema-text-cta">Explore the workspace <span aria-hidden="true">↓</span></Link></div><p className="bm-cinema-fineprint">Start with an account. Network features depend on provider permissions.</p></div>
    <div className="bm-cinema-orbit"><div className="bm-cinema-orbit-top"><span>CONNECTED CREATIVITY</span><span>01 / 04</span></div><Social3D/><div className="bm-cinema-orbit-bottom"><strong>One place for your channels.</strong><small>Plan with clarity. Publish with control.</small></div></div>
   </div>
   <div className="bm-cinema-scroll-cue" aria-hidden="true"><span/>SCROLL TO EXPLORE</div>
  </section>
  <section id="see-brandmind" className="bm-cinema-showcase bm-public-section bm-cinema-reveal">
   <div className="bm-site-container"><div className="bm-cinema-section-intro"><span className="bm-cinema-section-tag">THE WORKSPACE</span><h2>Less switching.<br/><em>More creating.</em></h2><p>See how planning, content and approvals fit together. This is an illustrative view of the BrandMind workflow—not live account data.</p></div><DemoWorkspace/></div>
  </section>
  <section className="bm-cinema-capabilities bm-public-section"><div className="bm-site-container"><div className="bm-cinema-section-intro bm-cinema-reveal"><span className="bm-cinema-section-tag">BUILT FOR THE WHOLE PROCESS</span><h2>Everything connects.<br/><em>Nothing gets lost.</em></h2></div><div className="bm-cinema-feature-grid">{capabilities.map((item,index)=><article className={"bm-cinema-feature bm-cinema-feature-"+item.kind+" bm-cinema-reveal"} key={item.number}><div className="bm-cinema-feature-top"><span>{item.eyebrow}</span><span>{item.number} / 04</span></div><div className="bm-cinema-feature-symbol" aria-hidden="true">{index===0?"✳":index===1?"▦":index===2?"↗":"◉"}</div><div><h3>{item.title}</h3><p>{item.description}</p></div></article>)}</div></div></section>
  <section className="bm-cinema-method bm-public-section"><div className="bm-site-container bm-cinema-method-layout"><div className="bm-cinema-method-copy bm-cinema-reveal"><span className="bm-cinema-section-tag">SIMPLE BY DESIGN</span><h2>More momentum.<br/><em>Fewer moving parts.</em></h2><p>BrandMind handles the workspace complexity so you can stay focused on your next campaign.</p><Link href="/signup" className="bm-cinema-inline-cta">Create your workspace <span aria-hidden="true">↗</span></Link></div><div className="bm-cinema-steps">{steps.map(step=><article key={step.number} className="bm-cinema-step bm-cinema-reveal"><span>{step.number}</span><div><h3>{step.title}</h3><p>{step.text}</p></div><i aria-hidden="true">↗</i></article>)}</div></div></section>
  <section className="bm-cinema-final bm-public-section"><div className="bm-site-container"><div className="bm-cinema-final-panel bm-cinema-reveal"><img src="/brandmind-logo.svg" alt="" width="64" height="64"/><span className="bm-cinema-section-tag">YOUR NEXT IDEA STARTS HERE</span><h2>Bring your brands<br/>into one place.</h2><p>Create your workspace, connect eligible channels and build a calmer publishing process.</p><div className="bm-cinema-cta"><Link href="/signup" className="bm-cinema-main-cta">Get started <span aria-hidden="true">↗</span></Link><Link href="/login" className="bm-cinema-text-cta">Already have an account? Sign in</Link></div></div></div></section>
 </div>
 </SiteShell>}
