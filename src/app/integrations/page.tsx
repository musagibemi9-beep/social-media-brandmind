import type {Metadata} from "next";
import Link from "next/link";
import {ChannelMark} from "@/components/marketing/social-story";
import SiteShell,{BottomCTA,Eyebrow} from "@/components/marketing/site-shell";

export const metadata:Metadata={
  title:"Social Integrations | BrandMind",
  description:"Explore BrandMind's social network integrations, including supported publishing, platform permissions and pilot connectors.",
  alternates:{canonical:"/integrations"},
};

const connected=[
  {platform:"Facebook",category:"Pages",detail:"Publish posts and supported images through an authorized Facebook Page connection.",icon:"f"},
  {platform:"Instagram",category:"Professional profiles",detail:"Publish eligible image posts and carousels through supported Instagram account connections.",icon:"◎"},
  {platform:"LinkedIn",category:"Personal profile",detail:"Create text and image posts with an authorized personal profile. Organization publishing requires separate access.",icon:"in"},
  {platform:"Bluesky",category:"Posts and images",detail:"Connect an account for text and supported images. Platform text and media limits apply.",icon:"✦"},
];
const restricted=[
  {platform:"X",type:"Provider access required",detail:"OAuth and an adapter are implemented; API entitlement or billing can restrict posting.",icon:"𝕏"},
  {platform:"TikTok",type:"Provider review required",detail:"Video posting requires an approved TikTok app and the necessary account permissions.",icon:"♪"},
  {platform:"Threads",type:"Meta app approval required",detail:"OAuth and publishing implementation exist; account access depends on Threads app approval.",icon:"@"},
  {platform:"YouTube",type:"Private upload pilot",detail:"Google OAuth and a private-upload pilot exist. Publishing is disabled pending setup and provider testing.",icon:"▶"},
  {platform:"Pinterest",type:"Connection pilot",detail:"OAuth, board selection and image Pin code exist. Publishing is disabled pending app credentials and testing.",icon:"P"},
];

export default function IntegrationsPage(){
  return <SiteShell current="integrations">
    <section className="bm-site-subhero"><div className="bm-site-container">
      <Eyebrow>INTEGRATIONS</Eyebrow><h1>Connect your channels. <span>Post from one place.</span></h1>
      <p>Connect the networks that matter to your brand, with clear visibility into what is supported and which permissions are still needed.</p>
      <div className="bm-site-actions"><Link href="/signup" className="bm-site-button">Start connecting <span aria-hidden="true">↗</span></Link><Link href="/support" className="bm-site-button bm-site-button-outline">Connection help</Link></div>
    </div></section>
    <section className="bm-site-section bm-site-integrations-section"><div className="bm-site-container">
      <div className="bm-site-section-header"><Eyebrow>CORE CHANNELS</Eyebrow><h2>Start with established workflows.</h2><p>These publishing pathways are implemented in BrandMind; actual availability still depends on each connected account and its permissions.</p></div>
      <div className="bm-site-integrations-grid">
        {connected.map(item=><article className="bm-site-integration-card" key={item.platform}>
          <div className="bm-site-integration-head"><ChannelMark id={item.platform.toLowerCase()} name={item.platform}/><span className="bm-site-integration-state">Publishing pathway</span></div>
          <h3>{item.platform}</h3><p className="bm-site-integration-type">{item.category}</p><p>{item.detail}</p>
        </article>)}
      </div>
      <div className="bm-site-section-header bm-site-integration-secondary"><Eyebrow>MORE OPTIONS</Eyebrow><h2>Additional platform integrations.</h2><p>Some providers have extra API, authentication or review requirements. BrandMind does not advertise these as universally available.</p></div>
      <div className="bm-site-integrations-grid">
        {restricted.map(item=><article className="bm-site-integration-card" key={item.platform}>
          <div className="bm-site-integration-head"><ChannelMark id={item.platform.toLowerCase()} name={item.platform}/><span className="bm-site-integration-state is-pilot">Setup or approval</span></div>
          <h3>{item.platform}</h3><p className="bm-site-integration-type">{item.type}</p><p>{item.detail}</p>
        </article>)}
      </div>
      <div className="bm-site-info-note"><strong>Connection transparency</strong><p>Connected status does not guarantee a particular network has approved all publishing or analytics capabilities. BrandMind validates requirements and reports provider outcomes.</p></div>
    </div></section>
    <BottomCTA title="Bring your brand and its channels together" description="Create your account, then connect the destinations for which you have permission." />
  </SiteShell>;
}
