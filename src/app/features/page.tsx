import type {Metadata} from "next";
import Link from "next/link";
import AppIcon from "@/components/app-icon";
import SiteShell,{BottomCTA,Eyebrow} from "@/components/marketing/site-shell";

export const metadata:Metadata={
  title:"Features | ARSTARCOM",
  description:"Explore ARSTARCOM features for brand intelligence, content planning, calendar scheduling, social publishing and publishing checks.",
  alternates:{canonical:"/features"},
};

const features=[
  {id:"brand",icon:"brain",label:"BRAND INTELLIGENCE",title:"Manage multiple brands in one place.",description:"Keep brand voice, audiences, identity and approved knowledge organized in a dedicated workspace. Build content from a consistent foundation rather than starting from scratch.",bullets:["Brand profiles and identity","Approved brand knowledge","Multiple brands within a workspace"]},
  {id:"content",icon:"pencil",label:"CONTENT WORKFLOW",title:"Create faster with AI.",description:"Use connected AI assistants to prepare drafts and campaign plans for your brand. Review, edit and approve before authorized publishing or scheduling. AI access depends on integration and permissions.",bullets:["Content library and drafts","Campaign planning","Media preparation and checks"]},
  {id:"calendar",icon:"calendar-check",label:"PLANNING",title:"Plan the month. Build the year.",description:"Bring upcoming posts into a calendar, work with the intended date and destination, and adjust the plan without losing track of the original content.",bullets:["Calendar-based scheduling","Posts across multiple dates","Separate destinations and content status"]},
  {id:"publishing",icon:"globe",label:"CONNECTED PUBLISHING",title:"Publish once across connected channels.",description:"Choose supported, authorized social accounts for each post. ARSTARCOM provides preflight checks and records publication outcomes rather than assuming every attempt succeeded.",bullets:["Social account connections","Destination-specific safeguards","Publishing status and recovery workflows"]},
  {id:"insights",icon:"chart-no-axes-column",label:"MEASUREMENT",title:"Use the signals that are actually available.",description:"Monitor publishing health and available platform performance data. ARSTARCOM distinguishes data that has been verified from integrations that still require access.",bullets:["Publishing visibility","Operational analytics","Platform-dependent performance insights"]},
];
export default function FeaturesPage(){
  return <SiteShell current="features">
    <section className="bm-site-subhero"><div className="bm-site-container">
      <Eyebrow>CAPABILITIES</Eyebrow><h1>Create. Schedule. <span>Publish in one place.</span></h1>
      <p>ARSTARCOM brings planning, content and publishing together while keeping each brand, account and permission distinct.</p>
      <div className="bm-site-actions"><Link href="/signup" className="bm-site-button">Get started</Link><Link href="/workflows" className="bm-site-button bm-site-button-outline">How it works</Link></div>
    </div></section>
    <section className="bm-site-section"><div className="bm-site-container bm-site-feature-list">
      {features.map(item=><article id={item.id} className="bm-site-feature-row" key={item.id}>
        <div className="bm-site-feature-symbol" aria-hidden="true"><AppIcon name={item.icon} size={32}/></div>
        <div><span className="bm-site-eyebrow-plain">{item.label}</span><h2>{item.title}</h2><p>{item.description}</p></div>
        <ul>{item.bullets.map(bullet=><li key={bullet}><span aria-hidden="true">✓</span>{bullet}</li>)}</ul>
      </article>)}
    </div></section>
    <BottomCTA />
  </SiteShell>;
}
