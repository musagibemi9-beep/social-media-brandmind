"use client";
import {useEffect,useRef,useState} from "react";
import {usePathname} from "next/navigation";
export default function PublicMotion(){
 const pathname=usePathname();
 const [enabled,setEnabled]=useState(false);
 const [available,setAvailable]=useState(false);
 const preference=useRef(true);
 useEffect(()=>{
  const reduced=window.matchMedia("(prefers-reduced-motion: reduce)");
  function sync(){let saved=true;try{saved=sessionStorage.getItem("bm-cinema-motion")!=="off"}catch{}preference.current=saved;setAvailable(!reduced.matches);setEnabled(saved&&!reduced.matches)}
  sync();reduced.addEventListener("change",sync);return()=>reduced.removeEventListener("change",sync);
 },[]);
 useEffect(()=>{
  const root=document.querySelector<HTMLElement>(".bm-site.bm-cinema-site");
  if(!root)return;
  root.dataset.cinema=enabled?"on":"off";
  const main=root.querySelector<HTMLElement>("main");
  const hero=main?.querySelector<HTMLElement>(".bm-public-hero,.bm-site-subhero");
  if(!enabled||!hero)return;
  if(hero.classList.contains("bm-social-hero")){
   let raf=0;const draw=()=>{raf=0;const rect=hero.getBoundingClientRect();const p=Math.max(0,Math.min(1,-rect.top/Math.max(1,rect.height*.65)));hero.style.setProperty("--bm-social-travel",String(p));};const schedule=()=>{if(!raf)raf=requestAnimationFrame(draw)};window.addEventListener("scroll",schedule,{passive:true});window.addEventListener("resize",schedule,{passive:true});schedule();return()=>{cancelAnimationFrame(raf);window.removeEventListener("scroll",schedule);window.removeEventListener("resize",schedule);hero.style.removeProperty("--bm-social-travel");delete root.dataset.cinema};
  }
  const canvas=document.createElement("canvas"); canvas.className="bm-depth-canvas";canvas.setAttribute("aria-hidden","true");
  const context=canvas.getContext("2d");if(!context)return;const ctx=context;
  hero.prepend(canvas);hero.classList.add("bm-depth-ready");
  let frame=0,w=0,h=0,ratio=1;
  function draw(){
   frame=0;const rect=hero!.getBoundingClientRect();
   if(rect.bottom<0||rect.top>innerHeight||document.hidden)return;
   const travel=Math.max(0,Math.min(1,-rect.top/Math.max(1,rect.height-innerHeight*.65)));
   const drift=travel*3.7;
   canvas.style.transform="translateY("+Math.max(0,Math.min(rect.height-h,-rect.top))+"px)";
   hero!.style.setProperty("--bm-depth-progress",String(travel));
   ctx.setTransform(ratio,0,0,ratio,0,0);ctx.clearRect(0,0,w,h);
   const cx=w*.72,cy=h*.48,f=Math.min(w,h)*.66;
   const light=ctx.createRadialGradient(cx,cy,0,cx,cy,Math.max(w,h)*.8);
   light.addColorStop(0,"#29496c");light.addColorStop(.48,"#102943");light.addColorStop(1,"#061323");ctx.fillStyle=light;ctx.fillRect(0,0,w,h);
   const project=(x:number,y:number,z:number):[number,number]=>[cx+x*f/z,cy+y*f/z];
   function line(a:[number,number],b:[number,number]){ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);ctx.stroke()}
   const corners:[number,number][]=[[-2.7,-1.6],[2.7,-1.6],[2.7,1.6],[-2.7,1.6]];
   const depths=Array.from({length:12},(_,i)=>.75+i*.72).map(z=>z-(drift%.72)).filter(z=>z>.34);
   const far=13,near=.35;
   ctx.strokeStyle="rgba(136,177,213,.20)";ctx.lineWidth=1;
   for(const [x,y] of corners)line(project(x,y,near),project(x,y,far));
   for(const x of [-1.8,-.9,0,.9,1.8]){line(project(x,1.6,near),project(x,1.6,far));line(project(x,-1.6,near),project(x,-1.6,far))}
   for(let i=depths.length-1;i>=0;i--){const z=depths[i];const p=corners.map(([x,y])=>project(x,y,z));
    ctx.strokeStyle="rgba(158,198,230,"+Math.max(.08,.36-z*.027)+")";ctx.lineWidth=Math.max(.6,2.2/z);
    ctx.beginPath();p.forEach(([x,y],j)=>j?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();ctx.stroke();
    ctx.strokeStyle="rgba(243,149,48,"+Math.max(.13,.55-z*.045)+")";ctx.lineWidth=Math.max(.7,2.5/z);
    line(project(-2.7,-1.6,z),project(-1.7,-1.6,z));line(project(1.7,1.6,z),project(2.7,1.6,z));
   }
   ctx.fillStyle="rgba(5,15,28,.60)";ctx.fillRect(0,0,w*.36,h);
  }
  function schedule(){if(!frame)frame=requestAnimationFrame(draw)}
  function resize(){w=hero!.clientWidth;h=Math.min(hero!.clientHeight,window.innerHeight);ratio=Math.min(devicePixelRatio||1,1.5,Math.sqrt(2000000/Math.max(1,w*h)));canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);canvas.style.width=w+"px";canvas.style.height=h+"px";schedule()}
  window.addEventListener("scroll",schedule,{passive:true});window.addEventListener("resize",resize,{passive:true});document.addEventListener("visibilitychange",schedule);resize();
  const observer="IntersectionObserver" in window?new IntersectionObserver(entries=>entries.forEach(e=>{if(e.isIntersecting){e.target.classList.add("bm-cinema-visible");observer?.unobserve(e.target)}}),{threshold:.08}):null;
  const nodes=Array.from(root.querySelectorAll<HTMLElement>(".bm-public-section,.bm-site-feature-row,.bm-site-timeline-item,.bm-site-integration-card"));
  for(const node of nodes)observer?.observe(node);
  return()=>{cancelAnimationFrame(frame);window.removeEventListener("scroll",schedule);window.removeEventListener("resize",resize);document.removeEventListener("visibilitychange",schedule);observer?.disconnect();canvas.remove();hero.classList.remove("bm-depth-ready");hero.style.removeProperty("--bm-depth-progress");nodes.forEach(node=>node.classList.remove("bm-cinema-visible"));delete root.dataset.cinema};
 },[pathname,enabled]);
 const publicPage=["/","/features","/workflows","/integrations","/support","/privacy","/terms"].includes(pathname);
 if(!publicPage||!available)return null;
 return <button type="button" className="bm-cinema-toggle" aria-pressed={enabled} onClick={()=>{const next=!enabled;preference.current=next;setEnabled(next);try{sessionStorage.setItem("bm-cinema-motion",next?"on":"off")}catch{}}}>{enabled?"Motion: on":"Motion: off"}</button>;
}
