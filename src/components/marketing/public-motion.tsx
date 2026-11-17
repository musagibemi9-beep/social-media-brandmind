"use client";
import {useEffect} from "react";
import {usePathname} from "next/navigation";
export default function PublicMotion(){const pathname=usePathname();useEffect(()=>{
 if(window.matchMedia("(prefers-reduced-motion: reduce)").matches)return;
 const root=document.querySelector<HTMLElement>(".bm-site"),app=document.querySelector<HTMLElement>(".bm-app main");
 const animation=app?.animate?.([{opacity:.86},{opacity:1}],{duration:250,easing:"ease-out"});
 let observer:IntersectionObserver|undefined;
 if(root&&"IntersectionObserver" in window){const nodes=Array.from(root.querySelectorAll<HTMLElement>(".bm-cinematic-reveal,.bm-site-feature-row,.bm-site-timeline-item,.bm-site-integration-card"));observer=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){e.target.classList.add("bm-in-view");observer?.unobserve(e.target)}}),{threshold:.05,rootMargin:"0px 0px 60px 0px"});for(const node of nodes){if(node.getBoundingClientRect().top<window.innerHeight)node.classList.add("bm-in-view");else{node.classList.add("bm-cinematic-reveal");observer.observe(node)}}root.classList.add("bm-motion-ready")}
 return()=>{animation?.cancel();observer?.disconnect();root?.classList.remove("bm-motion-ready")};
 },[pathname]);return null}
