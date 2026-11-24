import type {Metadata} from "next";
import Link from "next/link";
import SocialPlatformIcon from "@/components/social-platform-icon";
import styles from "./home.module.css";

export const metadata:Metadata={
 title:"BrandMind — Free all-in-one social media management",
 description:"Connect your social accounts. Create, schedule, publish and track performance.",
 alternates:{canonical:"/"}
};

const channels=[{id:"facebook",name:"Facebook",color:"#1877f2"},{id:"instagram",name:"Instagram",color:"#c13584"},{id:"linkedin",name:"LinkedIn",color:"#0a66c2"},{id:"bluesky",name:"Bluesky",color:"#168bff"}];

export default function Home(){return <div className={styles.page}>
 <a className={styles.skip} href="#home-heading">Skip to content</a>
 <header className={styles.header}>
  <Link href="/" className={styles.brand}>BrandMind<span>.</span></Link>
  <nav aria-label="Account"><Link href="/login">Sign in</Link><Link className={styles.button} href="/signup">Start Free</Link></nav>
 </header>
 <main>
  <section className={styles.hero} aria-labelledby="home-heading">
   <div className={styles.intro}>
    <p className={styles.welcome}>Welcome to BrandMind</p>
    <h1 id="home-heading">Free all-in-one<br className={styles.break}/> social media<br className={styles.break}/> management.</h1>
    <p className={styles.caption}>Reach more people.</p>
    <Link className={styles.button} href="/signup">Start Free <span aria-hidden="true">↗</span></Link>
    <p className={styles.note}>No credit card needed.</p>
   </div>
   <div className={styles.heroMedia}>
    <div className={styles.channelGrid} aria-label="Connected social networks">
     {channels.map(c=><div key={c.id} className={styles.channel} style={{color:c.color}}><SocialPlatformIcon platform={c.id} size={48}/><span>{c.name}</span></div>)}
    </div>
   </div>
  </section>
  <section className={styles.chapter} aria-labelledby="reach-heading">
   <span className={styles.index}>01</span><h2 id="reach-heading">Connect your social networks.</h2>
   <p>Reach your audience across supported channels.</p>
   <div className={styles.networkList}>{channels.map(c=><div key={c.id} style={{color:c.color}}><SocialPlatformIcon platform={c.id} size={30}/><span>{c.name}</span></div>)}</div>
  </section>
  <section className={styles.chapter} aria-labelledby="publish-heading">
   <span className={styles.index}>02</span><h2 id="publish-heading">Create. Schedule. Publish.</h2>
   <div className={styles.workflow}>{["Create content","Schedule posts","Publish to connected accounts"].map((label,i)=><article key={label}><span>0{i+1}</span><h3>{label}</h3></article>)}</div>
  </section>
  <section className={styles.chapter} aria-labelledby="track-heading">
   <span className={styles.index}>03</span><h2 id="track-heading">Track your performance.</h2>
   <p>Review available reach and engagement insights across connected accounts.</p>
   <div className={styles.metrics}>{["Reach","Engagement","Audience"].map(label=><article key={label}><h3>{label}</h3><p>Connect an account to view insights.</p></article>)}</div>
  </section>
  <section className={styles.closing}><h2>Start free. Scale as you grow.</h2><Link className={styles.button} href="/signup">Start Free</Link><p>No credit card needed.</p></section>
 </main>
 <footer className={styles.footer}><Link href="/" className={styles.brand}>BrandMind<span>.</span></Link><nav aria-label="Footer"><Link href="/support">Support</Link><Link href="/privacy">Privacy</Link><Link href="/terms">Terms</Link></nav><small>Platform availability depends on account permissions.</small></footer>
 </div>}
