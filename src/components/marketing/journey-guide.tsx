"use client";
import {useEffect,useState} from "react";
import Link from "next/link";
import {usePathname} from "next/navigation";
import {Creator} from "./social-story";

const chapters=[
 {id:"bm-post-once",label:"Post once",hint:"Choose your connected channels and skip repeating uploads."},
 {id:"bm-create-ai",label:"Create with AI",hint:"Prepare drafts with an authorized AI assistant. You approve the content."},
 {id:"bm-plan-ahead",label:"Save time scheduling",hint:"Plan ahead and schedule approved posts."},
 {id:"bm-many-brands",label:"Manage your brands",hint:"Keep each brand's accounts and content separate."},
 {id:"bm-start",label:"Start creating",hint:"Create an account when you're ready."},
];
const pages:Record<string,{label:string;hint:string;href:string;action:string}>={
 "/features":{label:"Explore features",hint:"Find the tools for creating, scheduling and managing brands.",href:"/workflows",action:"See the workflow"},
 "/workflows":{label:"How it works",hint:"Connect accounts, create, approve and schedule.",href:"/integrations",action:"Explore channels"},
 "/integrations":{label:"Connect your channels",hint:"See which platforms are supported and which need approval.",href:"/signup",action:"Create an account"},
 "/support":{label:"Get help",hint:"Find guidance on accounts, scheduling and publishing.",href:"/support#main-content",action:"View help"},
};
export default function JourneyGuide(){
 const pathname=usePathname();
 const [open,setOpen]=useState(false);
 const [visible,setVisible]=useState(false);
 const [active,setActive]=useState(0);
 useEffect(()=>{
   if(pathname!=="/")return;
   let frame=0;
   const sync=()=>{
    frame=0;
    const hero=document.querySelector<HTMLElement>(".bm-sales-hero");
    setVisible(window.scrollY>Math.max(100,(hero?.offsetHeight??650)*.46));
    const y=window.innerHeight*.47;
    let chosen=0;
    chapters.forEach((c,i)=>{const el=document.getElementById(c.id);if(el&&el.getBoundingClientRect().top<=y)chosen=i});
    setActive(chosen);
   };
   const queue=()=>{if(!frame)frame=requestAnimationFrame(sync)};
   queue();window.addEventListener("scroll",queue,{passive:true});window.addEventListener("resize",queue,{passive:true});
   return()=>{cancelAnimationFrame(frame);window.removeEventListener("scroll",queue);window.removeEventListener("resize",queue)};
 },[pathname]);
 const chapter=chapters[active];
 const page=pages[pathname??""];
 const home=pathname==="/";
 if(home?!visible:!page)return null;
 return <aside className={"bm-journey-guide"+(open?" bm-guide-open":"")} aria-label="BrandMind website guide">
  {open&&<div className="bm-guide-panel" id="bm-guide-panel">
    <div className="bm-guide-panel-top"><strong>Find your next step</strong><button type="button" onClick={()=>setOpen(false)} aria-label="Close website guide">×</button></div>
    <p>{home?chapter.hint:page?.hint}</p>
    {home?<nav aria-label="Explore the homepage">{chapters.map((c,i)=><a key={c.id} href={"#"+c.id} aria-current={i===active?"location":undefined} onClick={()=>setOpen(false)}><span>{String(i+1).padStart(2,"0")}</span>{c.label}<span>↗</span></a>)}</nav>:page?<Link href={page.href} className="bm-guide-page-link" onClick={()=>setOpen(false)}>{page.action} →</Link>:null}
    <Link href="/signup" className="bm-guide-start" onClick={()=>setOpen(false)}>Start creating →</Link><Link className="bm-guide-home" href="/" onClick={()=>setOpen(false)}>⌂ Home</Link>
  </div>}
  <button type="button" className="bm-guide-trigger" aria-expanded={open} aria-label={open?"Close website guide":"Open website guide"} aria-controls={open?"bm-guide-panel":undefined} onClick={()=>setOpen(v=>!v)}>
   <span className="bm-guide-avatar"><Creator guide/></span><span className="bm-guide-speech"><small>YOUR GUIDE</small><strong>{home?chapter.label:page?.label}</strong></span><span className="bm-guide-arrow" aria-hidden="true">{open?"−":"↖"}</span>
  </button>
 </aside>;
}
