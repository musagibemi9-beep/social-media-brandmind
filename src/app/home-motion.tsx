"use client";
import { useEffect, useRef, type ReactNode } from "react";

export default function HomeMotion({children,className}:{children:ReactNode;className:string}){
 const root=useRef<HTMLDivElement>(null);
 useEffect(()=>{
  const element=root.current;if(!element)return;
  const host:HTMLDivElement=element;
  const scenes=Array.from(host.querySelectorAll<HTMLElement>("[data-scene]"));
  const media=window.matchMedia("(prefers-reduced-motion: reduce)");
  let frame=0;
  const visible=new Set<HTMLElement>();
  function paint(){
   frame=0;
   if(media.matches||document.hidden)return;
   const vh=window.innerHeight||1;
   for(const scene of visible){
    const r=scene.getBoundingClientRect();
    if(scene.hasAttribute("data-camera")){
     const travel=Math.max(1,r.height-vh);
     const advance=Math.max(-1,Math.min(1.4,-r.top/travel));
     scene.style.setProperty("--camera-travel",advance.toFixed(3));
    }
    const p=Math.max(0,Math.min(1,(vh-r.top)/(vh+r.height)));
    scene.style.setProperty("--scene-progress",p.toFixed(3));
    scene.style.setProperty("--scene-shift",((p-.5)*-34).toFixed(2)+"px");
    scene.style.setProperty("--scene-expand",(.96+p*.08).toFixed(3));
   }
  }
  function schedule(){if(!frame&&!media.matches&&!document.hidden)frame=requestAnimationFrame(paint)}
  const observer=typeof IntersectionObserver!=="undefined"?new IntersectionObserver(entries=>{
   for(const entry of entries){const node=entry.target as HTMLElement;if(entry.isIntersecting){visible.add(node);node.dataset.inView="true"}else{visible.delete(node);node.dataset.inView="false"}}
   schedule();
  },{rootMargin:"0px 0px 8% 0px",threshold:0.05}):null;
  function mode(){host.dataset.motion=media.matches||!observer?"off":"on";if(media.matches){scenes.forEach(s=>{s.style.removeProperty("--scene-progress");s.style.removeProperty("--scene-shift");s.style.removeProperty("--scene-expand");s.style.removeProperty("--camera-travel")});if(frame){cancelAnimationFrame(frame);frame=0}}else schedule()}
  if(observer)scenes.forEach(scene=>observer.observe(scene));
  mode();window.addEventListener("scroll",schedule,{passive:true});window.addEventListener("resize",schedule,{passive:true});document.addEventListener("visibilitychange",schedule);media.addEventListener("change",mode);
  return()=>{observer?.disconnect();if(frame)cancelAnimationFrame(frame);window.removeEventListener("scroll",schedule);window.removeEventListener("resize",schedule);document.removeEventListener("visibilitychange",schedule);media.removeEventListener("change",mode);delete host.dataset.motion;scenes.forEach(s=>{delete s.dataset.inView;s.style.removeProperty("--scene-progress");s.style.removeProperty("--scene-shift");s.style.removeProperty("--scene-expand");s.style.removeProperty("--camera-travel")})}
 },[]);
 return <div ref={root} className={className}>{children}</div>
}
