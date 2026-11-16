"use client";
import {useEffect,useRef} from "react";
type Point={x:number;y:number;life:number};
type Ripple={x:number;y:number;life:number};
/** Lightweight local ocean-light pointer field; no networking or tracking. */
export default function FluidCursorCanvas(){
 const ref=useRef<HTMLCanvasElement>(null);
 useEffect(()=>{
  const canvas=ref.current; const hero=canvas?.closest<HTMLElement>(".bm-site-hero");
  if(!canvas||!hero||window.matchMedia("(prefers-reduced-motion: reduce)").matches||!window.matchMedia("(pointer: fine)").matches)return;
  const ctx=canvas.getContext("2d",{alpha:true});if(!ctx)return;
  let w=0,h=0,raf=0,last=0,lastRipple=0,live=false,visible=true,closed=false;
  let tx=0,ty=0,x=0,y=0;
  const trail:Point[]=[],ripples:Ripple[]=[];
  function resize(){
   const r=hero!.getBoundingClientRect();w=Math.max(1,r.width);h=Math.max(1,r.height);
   const dpr=Math.min(window.devicePixelRatio||1,1.5);
   canvas!.width=Math.round(w*dpr);canvas!.height=Math.round(h*dpr);
   ctx!.setTransform(dpr,0,0,dpr,0,0);
  }
  function draw(time:number){
   raf=0;if(closed||!visible)return;
   if(time-last<25){raf=requestAnimationFrame(draw);return}
   const dt=Math.min(2,Math.max(.5,(time-(last||time-25))/25));last=time;
   ctx!.clearRect(0,0,w,h);
   if(live){x+=(tx-x)*.24;y+=(ty-y)*.24;trail.push({x,y,life:1});if(trail.length>35)trail.shift()}
   for(let i=trail.length-1;i>=0;i--){trail[i].life-=dt*.038;if(trail[i].life<=0)trail.splice(i,1)}
   for(let i=ripples.length-1;i>=0;i--){ripples[i].life-=dt*.025;if(ripples[i].life<=0)ripples.splice(i,1)}
   ctx!.save();ctx!.globalCompositeOperation="screen";
   if(trail.length>1){
    const path=new Path2D();path.moveTo(trail[0].x,trail[0].y);
    for(let i=1;i<trail.length-1;i++)path.quadraticCurveTo(trail[i].x,trail[i].y,(trail[i].x+trail[i+1].x)/2,(trail[i].y+trail[i+1].y)/2);
    const end=trail[trail.length-1];path.lineTo(end.x,end.y);
    const opacity=Math.min(1,trail.length/9)*Math.min(1,trail[0].life+.25);
    ctx!.lineCap="round";ctx!.lineJoin="round";
    ctx!.lineWidth=28;ctx!.strokeStyle="rgba(42,130,255,"+(opacity*.085).toFixed(3)+")";
    ctx!.shadowBlur=30;ctx!.shadowColor="rgba(60,170,255,.32)";ctx!.stroke(path);
    ctx!.shadowBlur=0;ctx!.lineWidth=5;ctx!.strokeStyle="rgba(76,211,255,"+(opacity*.3).toFixed(3)+")";ctx!.stroke(path);
    ctx!.lineWidth=1.2;ctx!.strokeStyle="rgba(226,249,255,"+(opacity*.56).toFixed(3)+")";ctx!.stroke(path);
   }
   for(const q of ripples){const radius=10+(1-q.life)*96;ctx!.beginPath();ctx!.ellipse(q.x,q.y,radius,radius*.39,-.13,0,Math.PI*2);ctx!.lineWidth=1.4;ctx!.strokeStyle="rgba(91,222,255,"+(.22*q.life*q.life).toFixed(3)+")";ctx!.stroke()}
   ctx!.restore();if(live||trail.length||ripples.length)raf=requestAnimationFrame(draw);
  }
  function schedule(){if(!raf&&visible&&!closed)raf=requestAnimationFrame(draw)}
  function move(e:PointerEvent){
   const r=hero!.getBoundingClientRect();tx=e.clientX-r.left;ty=e.clientY-r.top;
   if(!live){x=tx;y=ty;live=true}
   if(e.timeStamp-lastRipple>145){ripples.push({x:tx,y:ty,life:1});if(ripples.length>8)ripples.shift();lastRipple=e.timeStamp}
   schedule();
  }
  function leave(){live=false;schedule()}
  function visibility(){visible=document.visibilityState==="visible";if(visible)schedule();else{cancelAnimationFrame(raf);raf=0}}
  const ro=new ResizeObserver(resize);
  const io=new IntersectionObserver(es=>{visible=Boolean(es[0]?.isIntersecting)&&document.visibilityState==="visible";if(visible)schedule();else{cancelAnimationFrame(raf);raf=0}},{threshold:0});
  resize();ro.observe(hero);io.observe(hero);hero.addEventListener("pointermove",move,{passive:true});hero.addEventListener("pointerleave",leave,{passive:true});document.addEventListener("visibilitychange",visibility);
  return()=>{closed=true;cancelAnimationFrame(raf);ro.disconnect();io.disconnect();hero.removeEventListener("pointermove",move);hero.removeEventListener("pointerleave",leave);document.removeEventListener("visibilitychange",visibility)};
 },[]);
 return <canvas ref={ref} aria-hidden="true" className="bm-cinematic-canvas"/>;
}
