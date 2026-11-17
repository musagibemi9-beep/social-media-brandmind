"use client";
import {useEffect,useRef} from "react";
type Point={x:number;y:number;life:number;dark:boolean};
/** Viewport-wide ocean trail. No tracking or networking. */
export default function FluidCursorCanvas(){
 const ref=useRef<HTMLCanvasElement>(null);
 useEffect(()=>{
 const canvas=ref.current;if(!canvas)return;
 const reduced=window.matchMedia("(prefers-reduced-motion: reduce)"),fine=window.matchMedia("(pointer: fine)");
 const ctx=canvas.getContext("2d",{alpha:true});if(!ctx)return;const c=ctx;
 let w=0,h=0,raf=0,last=0,lastRipple=0,closed=false,tx=0,ty=0,x=0,y=0,hasPoint=false,dark=false,lastMove=0;
 const trail:Point[]=[],ripples:Point[]=[];
 function enabled(){return !closed&&!reduced.matches&&fine.matches&&document.visibilityState==="visible"}
 function resize(){w=window.innerWidth;h=window.innerHeight;const dpr=Math.min(window.devicePixelRatio||1,1.35,Math.sqrt(2300000/Math.max(1,w*h)));canvas!.width=Math.round(w*dpr);canvas!.height=Math.round(h*dpr);c.setTransform(dpr,0,0,dpr,0,0);trail.length=0;ripples.length=0;hasPoint=false}
 function clear(){cancelAnimationFrame(raf);raf=0;trail.length=0;ripples.length=0;hasPoint=false;c.clearRect(0,0,w,h)}
 function frame(t:number){raf=0;if(!enabled()){clear();return}if(t-last<24){raf=requestAnimationFrame(frame);return}
 const dt=Math.min(2,Math.max(.5,(t-(last||t-24))/24));last=t;c.clearRect(0,0,w,h);
 if(hasPoint&&t-lastMove<145){x+=(tx-x)*.32;y+=(ty-y)*.32;trail.push({x,y,dark,life:1});if(trail.length>34)trail.shift()}
 for(const a of [trail,ripples])for(let i=a.length-1;i>=0;i--){a[i].life-=dt*(a===trail ? .045 : .025);if(a[i].life<=0)a.splice(i,1)}
 c.lineCap="round";c.lineJoin="round";
 for(let i=1;i<trail.length;i++){const a=trail[i-1],b=trail[i],alpha=Math.min(a.life,b.life),rgb=b.dark?"100,225,255":"44,117,235";c.beginPath();c.moveTo(a.x,a.y);c.lineTo(b.x,b.y);c.lineWidth=19*alpha+2;c.strokeStyle="rgba("+rgb+","+(alpha*(b.dark ? .10 : .045))+")";c.stroke();c.lineWidth=2.2*alpha+.3;c.strokeStyle="rgba("+rgb+","+(alpha*(b.dark ? .52 : .24))+")";c.stroke()}
 for(const p of ripples){const r=8+(1-p.life)*62;c.beginPath();c.ellipse(p.x,p.y,r,r*.48,-.12,0,Math.PI*2);c.lineWidth=1.25;c.strokeStyle="rgba("+(p.dark?"111,225,255":"53,126,232")+","+(p.life*p.life*(p.dark ? .23 : .12))+")";c.stroke()}
 if(trail.length||ripples.length||(hasPoint&&t-lastMove<145))raf=requestAnimationFrame(frame)}
 function schedule(){if(!raf&&enabled())raf=requestAnimationFrame(frame)}
 function move(e:PointerEvent){if(!enabled()||e.pointerType!=="mouse")return;tx=e.clientX;ty=e.clientY;const el=e.target instanceof Element?e.target:null;
 dark=Boolean(el?.closest(".bm-site-hero,.bm-site-subhero,.bm-site-header,.bm-site-footer,.bm-auth-story,.bm-site-final,.bm-app[data-theme=obsidian],.bm-sidebar,.bm-auth-status"));
 if(!hasPoint||performance.now()-lastMove>220){x=tx;y=ty;hasPoint=true}
 lastMove=performance.now();if(lastMove-lastRipple>140){ripples.push({x:tx,y:ty,dark,life:1});lastRipple=lastMove;if(ripples.length>7)ripples.shift()}schedule()}
 function changed(){if(!enabled())clear()}
 resize();window.addEventListener("resize",resize,{passive:true});window.addEventListener("pointermove",move,{passive:true});document.addEventListener("visibilitychange",changed);reduced.addEventListener("change",changed);fine.addEventListener("change",changed);
 return()=>{closed=true;clear();window.removeEventListener("resize",resize);window.removeEventListener("pointermove",move);document.removeEventListener("visibilitychange",changed);reduced.removeEventListener("change",changed);fine.removeEventListener("change",changed)};
 },[]);
 return <canvas className="bm-cinematic-canvas bm-global-ocean" ref={ref} aria-hidden="true"/>;
}
