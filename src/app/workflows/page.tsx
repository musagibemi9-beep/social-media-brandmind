import type {Metadata} from "next";
import Link from "next/link";
import SiteShell,{BottomCTA,Eyebrow} from "@/components/marketing/site-shell";

export const metadata:Metadata={
  title:"How It Works | BrandMind",
  description:"Understand the BrandMind workflow: define your brand, organize content, connect social accounts, schedule and review publication.",
  alternates:{canonical:"/workflows"},
};
const steps=[
 {n:"01",label:"THE FOUNDATION",title:"Create a workspace for your brand.",description:"Set up a brand and its identity before preparing content. Keep work for different brands separate.",tag:"Brand profile"},
 {n:"02",label:"THE IDEAS",title:"Turn the plan into editable content.",description:"Collect ideas, write captions and prepare appropriate media. Save drafts to develop later.",tag:"Content library"},
 {n:"03",label:"THE DESTINATIONS",title:"Connect the accounts you are authorized to use.",description:"Connect supported social profiles through their approved workflows. Provider permissions and setup determine which actions are available.",tag:"Social accounts"},
 {n:"04",label:"THE CALENDAR",title:"Decide what goes out and when.",description:"Select the intended brand, destinations and schedule. Review required media and provider constraints before publishing.",tag:"Calendar"},
 {n:"05",label:"THE RESULT",title:"Verify the result, then improve.",description:"Check publishing status and available insights. When a provider response is uncertain, verify before retrying to avoid duplicate posts.",tag:"Publishing visibility"},
];
export default function WorkflowsPage(){
  return <SiteShell current="workflows">
    <section className="bm-site-subhero"><div className="bm-site-container">
      <Eyebrow>A SIMPLE SYSTEM</Eyebrow><h1>One workflow. <span>Every post with purpose.</span></h1>
      <p>Clear steps for taking a piece of content from initial thinking to an authorized social post.</p>
      <div className="bm-site-actions"><Link href="/signup" className="bm-site-button">Create a workspace <span aria-hidden="true">↗</span></Link><Link href="/features" className="bm-site-button bm-site-button-outline">Explore features</Link></div>
    </div></section>
    <section className="bm-site-section"><div className="bm-site-container bm-site-timeline">
      {steps.map(item=><article key={item.n} className="bm-site-timeline-item">
        <span className="bm-site-timeline-number">{item.n}</span>
        <div><span className="bm-site-eyebrow-plain">{item.label}</span><h2>{item.title}</h2><p>{item.description}</p></div>
        <span className="bm-site-timeline-tag">{item.tag}</span>
      </article>)}
    </div></section>
    <BottomCTA title="A simpler way to build your next campaign" description="Give your content one clear home from planning to publishing." />
  </SiteShell>;
}
