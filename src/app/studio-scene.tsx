"use client";

import { useRef, useState } from "react";
import AppIcon from "@/components/app-icon";
import OrbitGlobe from "./orbit-globe";
import styles from "./home.module.css";

const views = [
  { name: "Create", icon: "sparkles" },
  { name: "Schedule", icon: "calendar" },
  { name: "Measure", icon: "chart-no-axes-column" },
] as const;
export default function StudioScene() {
  const [view, setView] = useState(0);
  const stage = useRef<HTMLDivElement>(null);
  function aim(x: number, y: number) {
    stage.current?.style.setProperty("--aim-x", x + "deg");
    stage.current?.style.setProperty("--aim-y", y + "deg");
  }
  return <div className={styles.showcase}>
    <div className={styles.stage} ref={stage} onPointerMove={event => {
      if (event.pointerType !== "mouse" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      const box = event.currentTarget.getBoundingClientRect();
      aim(10 * ((event.clientX - box.left) / box.width - .5), -8 * ((event.clientY - box.top) / box.height - .5));
    }} onPointerLeave={() => aim(0, 0)}>
      <OrbitGlobe/>
      <div className={styles.world} data-view={view}>
        <div className={styles.display}>
          <div className={styles.screen}>
            <div className={styles.screenBar}><strong>ARSTARCOM</strong><span>Studio preview</span></div>
            {view === 0 ? <img src="/marketing/hero.webp" width="1600" height="900" alt="Campaign artwork with two creators using a phone and laptop" fetchPriority="high"/> :
             view === 1 ? <div className={styles.demoCalendar}><strong>Publishing calendar</strong><div>{["Mon","Tue","Wed","Thu","Fri"].map((d,i)=><span key={d}>{d}<b>{16+i}</b>{i===2 && <em>Post</em>}</span>)}</div></div> :
             <div className={styles.demoChart}><strong>Post reach</strong><div aria-label="Illustrative rising reach across seven days">{[28,39,33,58,49,75,93].map((h,i)=><i key={i} style={{height:h+"%"}}/>)}</div><small>Illustrative performance</small></div>}
          </div>
        </div>
        <div className={styles.deck} aria-hidden="true"><div className={styles.keys}>{Array.from({length:48},(_,i)=><i key={i}/>)}</div><div className={styles.pad}/></div>
      </div>
    </div>
    <div className={styles.scenePicker} aria-label="Explore the studio preview">{views.map((item,i)=><button key={item.name} type="button" aria-pressed={i===view} onClick={()=>setView(i)} className="inline-flex items-center gap-1.5"><AppIcon name={item.icon} size={14}/>{item.name}</button>)}</div>
  </div>;
}
