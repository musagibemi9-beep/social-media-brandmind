"use client";
import {useEffect} from "react";
/** Reveal sections on scroll; all content remains visible without JavaScript. */
export default function PublicMotion(){
 useEffect(()=>{
  const root=document.querySelector<HTMLElement>(".bm-site");if(!root||window.matchMedia("(prefers-reduced-motion: reduce)").matches||!window.IntersectionObserver)return;
  const nodes=Array.from(root.querySelectorAll<HTMLElement>(".bm-cinematic-reveal"));
  const io=new IntersectionObserver(entries=>{entries.forEach(entry=>{if(entry.isIntersecting){entry.target.classList.add("bm-in-view");io.unobserve(entry.target)}})},{threshold:.08,rootMargin:"0px 0px 45px 0px"});
  root.classList.add("bm-motion-ready");nodes.forEach(n=>io.observe(n));
  return()=>{io.disconnect();root.classList.remove("bm-motion-ready")};
 },[]);
 return null;
}
