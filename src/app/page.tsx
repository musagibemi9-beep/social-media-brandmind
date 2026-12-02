import type { Metadata } from "next";
import type { CSSProperties } from "react";
import Link from "next/link";
import AppIcon from "@/components/app-icon";
import SocialPlatformIcon from "@/components/social-platform-icon";
import StudioScene from "./studio-scene";
import HomeMotion from "./home-motion";
import styles from "./home.module.css";

export const metadata: Metadata = {
 title: "ARSTARCOM | All in one social media",
 description: "Reach more people. Connect your social accounts, create, schedule, publish and track performance.",
 alternates: { canonical: "/" }
};
const channels = [
 { id: "facebook", name: "Facebook", color: "#1877f2" },
 { id: "instagram", name: "Instagram", color: "#c13584" },
 { id: "linkedin", name: "LinkedIn", color: "#0a66c2" },
 { id: "bluesky", name: "Bluesky", color: "#168bff" }
];
const audiencePositions = [[11,17],[31,10],[69,10],[89,17],[12,73],[31,86],[69,86],[88,73]];
const asset = (name: string) => "/marketing/" + name + ".webp";

function StartFree(){return <><Link className={styles.button} href="/signup"><span className="inline-flex items-center gap-1.5">Start Free <AppIcon name="arrow-right" size={15}/></span></Link><p className={styles.note}>No credit card needed.</p></>}

function AudienceScene(){
 return <div className={styles.audienceScene} data-layer aria-label="Illustration of a connected audience">
  <img className={styles.sceneBackdrop} src={asset("background")} alt="" loading="lazy" decoding="async" width="1600" height="900"/>
  <svg viewBox="0 0 1000 540" className={styles.connections} preserveAspectRatio="none" aria-hidden="true">
   {audiencePositions.map(([x,y],i)=><path key={i} d={`M500 270 Q${x*10} 270 ${x*10} ${y*5.4}`} pathLength="1" style={{"--delay": i*70+"ms"} as CSSProperties}/>)}
  </svg>
  <img src={asset("laptop")} className={styles.hubLaptop} alt="" loading="lazy" decoding="async" width="513" height="337"/>
  <img src={asset("phone")} className={styles.hubPhone} alt="" loading="lazy" decoding="async" width="233" height="338"/>
  {audiencePositions.map(([x,y],i)=><img key={i} className={styles.audiencePerson} src={asset("audience-"+String(i+1).padStart(2,"0"))} alt="" loading="lazy" decoding="async" width="190" height="186" style={{"--x":x+"%","--y":y+"%","--delay":i*85+"ms"} as CSSProperties}/>)}
 </div>
}
function PublishingPreview(){return <div className={styles.publishVisual} data-layer>
 <div className={styles.devicePair} aria-hidden="true"><img src={asset("dashboard")} alt="" width="1600" height="900" loading="lazy"/><img src={asset("phone")} alt="" width="233" height="338" loading="lazy"/></div>
 <div className={styles.calendar} aria-label="Illustrative publishing calendar">
  <div className={styles.calendarHead}><strong>Publishing calendar</strong><small>Illustrative preview</small></div>
  <div className={styles.days}>{["Mon","Tue","Wed","Thu","Fri"].map((d,i)=><div className={styles.day} key={d}><span>{d}</span><strong>{i+16}</strong>{[0,1,3].includes(i)&&<div className={styles.calendarPost} style={{"--delay":i*110+"ms"} as CSSProperties}><SocialPlatformIcon platform={channels[i%4].id} size={20}/><span>{i===0?"Draft":i===1?"Scheduled":"Approved"}</span></div>}</div>)}</div>
  <div className={styles.workflow}>{["Create","Schedule","Publish"].map(v=><span key={v}>{v}</span>)}</div>
 </div>
 </div>}
function GalleryField() {
 const stars = Array.from({ length: 34 }, (_, i) => (
  <i key={i} style={{left: ((i * 47 + 13) % 101) + "%", top: ((i * 31 + i * i + 7) % 97) + "%"}} />
 ));
 return <div className={styles.galleryField} aria-hidden="true">{stars}</div>;
}
export default function Home(){return <HomeMotion className={styles.page}>
 <a className={styles.skip} href="#home-heading">Skip to content</a>
 <header className={styles.header}><Link href="/" className={styles.brand}>ARSTARCOM</Link><nav aria-label="Account"><Link href="/login">Sign in</Link><Link className={styles.button} href="/signup"><span className="inline-flex items-center gap-1.5">Start Free <AppIcon name="arrow-right" size={14}/></span></Link></nav></header>
 <main>
  <section className={styles.hero} data-scene aria-labelledby="home-heading">
   <img className={styles.heroBackground} src={asset("background")} alt="" width="1600" height="900" decoding="async"/>
   <div className={styles.intro}><p className={styles.welcome}>Welcome to ARSTARCOM</p><h1 id="home-heading">ALL IN ONE<br/> SOCIAL MEDIA</h1><p className={styles.caption}>Reach more people<br/>Accelerate your growth</p><p className={styles.aiCaption}>Leverage the power of automation with AI agents</p><StartFree/></div>
   <StudioScene/>
   <div className={styles.channelRow} aria-label="Supported social networks">{channels.map(c=><div key={c.id} style={{color:c.color}}><SocialPlatformIcon platform={c.id} size={26}/><span>{c.name}</span></div>)}</div>
  </section>
  <section className={styles.cameraTrack} data-scene data-camera aria-labelledby="reach-heading">
   <div className={styles.cameraStage}><GalleryField/><div className={styles.chapter+" "+styles.cameraFrame}>
   <div className={styles.chapterCopy}><h2 id="reach-heading">Reach more people</h2><p>Connect your social networks.</p></div>
   <div className={styles.featureArt} data-layer><img src={asset("reach")} alt="A professional connecting with businesses and communities around the world" width="1600" height="900" loading="lazy" decoding="async"/></div>
   </div></div>
  </section>
  <section className={styles.networkChapter} data-scene aria-label="Connected audiences">
   <AudienceScene/>
   <div className={styles.chapterCopy} style={{textAlign:"center",margin:"clamp(28px,5vw,72px) auto 28px"}}><h2 style={{fontFamily:"var(--font-arstar-body), Arial, sans-serif",fontSize:"clamp(36px,4.7vw,74px)",fontWeight:700,lineHeight:1.12,letterSpacing:"-.04em",color:"#111",margin:"0 0 16px"}}>Manage your brand</h2><p className={styles.benefitPrimary}>Increase brand awareness</p><p className={styles.benefitSecondary}>Reach more markets. Understand your audience.</p></div>
   <div className={styles.companyRow}>{[1,2,3].map(i=><img key={i} src={asset("company-0"+i)} alt="" width="460" height="147" loading="lazy" decoding="async" style={{"--delay":i*100+"ms"} as CSSProperties}/>)}</div>
  </section>
  <section className={styles.cameraTrack} data-scene data-camera aria-labelledby="publish-heading">
   <div className={styles.cameraStage}><GalleryField/><div className={styles.chapter+" "+styles.reverse+" "+styles.cameraFrame}>
   <div className={styles.chapterCopy}><h2 id="publish-heading">Create. Schedule. Publish</h2><p>Manage your connected social accounts.</p></div>
   <PublishingPreview/>
   </div></div>
  </section>
  <section className={styles.cameraTrack} data-scene data-camera aria-labelledby="track-heading">
   <div className={styles.cameraStage}><GalleryField/><div className={styles.chapter+" "+styles.cameraFrame}>
   <div className={styles.chapterCopy}><h2 id="track-heading">Track your performance</h2><p className={styles.benefitPrimary}>Reach. Engagement. Audience.</p><p className={styles.benefitSecondary}>Your goals: Get leads. Answer messages.</p></div>
   <figure className={styles.featureArt} data-layer><img src={asset("analytics")} alt="Concept illustration of a person reviewing analytics on a laptop" width="1600" height="900" loading="lazy" decoding="async"/><figcaption>Illustrative interface</figcaption></figure>
   </div></div>
  </section>
  <section className={styles.closing} data-scene><img className={styles.closingBackground} src={asset("background")} alt="" width="1600" height="900" loading="lazy"/><div><h2>Start free<br/>Scale as you grow</h2><StartFree/></div></section>
 </main>
 <footer className={styles.footer}><Link href="/" className={styles.brand}>ARSTARCOM</Link><nav aria-label="Footer"><Link href="/features">Features</Link><Link href="/workflows">How it works</Link><Link href="/integrations">Integrations</Link><Link href="/support">Support</Link><Link href="/privacy-policy">Privacy Policy</Link><Link href="/terms-of-service">Terms of Service</Link></nav></footer>
 </HomeMotion>}
