"use client";
import {useEffect,useRef,useState} from "react";
import SocialPlatformIcon from "@/components/social-platform-icon";
const marks=[{id:"facebook",name:"Facebook",color:"#1877f2",edge:"#094ba3",x:-1.17,y:.76,z:.2},{id:"instagram",name:"Instagram",color:"#d62976",edge:"#862458",x:1.08,y:.8,z:-.38},{id:"linkedin",name:"LinkedIn",color:"#0a66c2",edge:"#063e79",x:-1.05,y:-.78,z:-.25},{id:"bluesky",name:"Bluesky",color:"#168bff",edge:"#0756a8",x:1.02,y:-.72,z:.35}];
type V=[number,number,number];type P=[number,number];
export default function Social3D(){
 const wrap=useRef<HTMLDivElement>(null),canvas=useRef<HTMLCanvasElement>(null);
 const [ready,setReady]=useState(false);
 useEffect(()=>{
 const host=wrap.current,el=canvas.current;if(!host||!el)return;
 const g=el.getContext("2d");if(!g)return;const ctx=g;
 const reduce=matchMedia("(prefers-reduced-motion: reduce)");
 let raf=0,w=0,h=0,dpr=1,px=0,py=0,dead=false;
 const images=Array.from(host.querySelectorAll<SVGSVGElement>(".bm-3d-source svg")).map(svg=>{
 const clone=svg.cloneNode(true) as SVGSVGElement;clone.setAttribute("xmlns","http://www.w3.org/2000/svg");clone.setAttribute("width","256");clone.setAttribute("height","256");clone.setAttribute("color","white");const img=new Image();img.onload=()=>schedule();img.src="data:image/svg+xml;charset=utf-8,"+encodeURIComponent(new XMLSerializer().serializeToString(clone));return img;
 });
 function draw(){
 raf=0;if(dead||!w||!h)return;
 const r=host!.getBoundingClientRect();if(r.bottom<0||r.top>innerHeight)return;
 const motion=!reduce.matches&&host!.closest(".bm-site")?.getAttribute("data-cinema")!=="off";
 const progress=motion?Math.max(0,Math.min(1,(innerHeight*.32-r.top)/Math.max(220,r.height*.95))):0;
 // Keep each 3D logo within its own responsive 2x2 cell. Projection
 // rotates the tile locally rather than moving its label around the scene.
 const f=Math.min(w*.82,h*.90),camera=4.7-progress*.18,cx=w*.5,cy=h*.49;
 const project=([x,y,z]:V):P=>[x*f/(camera-z),-y*f/(camera-z)];
 ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
 const glow=ctx.createRadialGradient(cx,cy,0,cx,cy,Math.max(w,h)*.52);glow.addColorStop(0,"#9bbce52b");glow.addColorStop(1,"#487eb400");ctx.fillStyle=glow;ctx.fillRect(0,0,w,h);
 const ordered=marks.map((m,i)=>({...m,i})).sort((a,b)=>a.z-b.z);
 for(const m of ordered){
 const ay=(m.i%2?-1:1)*.30+progress*.55+(motion?px*.14:0),ax=.22+progress*.16+(motion?py*.12:0),az=(m.i%2?1:-1)*.08;
 const transform=([x,y,z]:V):V=>{const a=x*Math.cos(ay)+z*Math.sin(ay),b=-x*Math.sin(ay)+z*Math.cos(ay),c=y*Math.cos(ax)-b*Math.sin(ax),d=y*Math.sin(ax)+b*Math.cos(ax);return [a*Math.cos(az)-c*Math.sin(az),c*Math.cos(az)+a*Math.sin(az),d+m.z]};
 const col=m.i%2,row=Math.floor(m.i/2);
 const cellX=w*(col===0?.25:.75),cellY=h*(row===0?.25:.75);
 const point=(x:number,y:number,z:number):P=>{
  const [dx,dy]=project(transform([x,y,z]));
  return [cellX+dx,cellY+dy];
 };
 const radius=.73,corner=.19,depth=.31;const ring:P[]=[];
 for(let k=0;k<4;k++){const a=k*Math.PI/2;const ox=(k===0||k===3?1:-1)*(radius-corner),oy=(k<2?1:-1)*(radius-corner);for(let j=0;j<=7;j++){const t=a+j*Math.PI/14;ring.push([ox+Math.cos(t)*corner,oy+Math.sin(t)*corner])}}
 const front=ring.map(([x,y])=>point(x,y,depth/2)),back=ring.map(([x,y])=>point(x,y,-depth/2));
 const poly=(p:P[],fill:string|CanvasGradient)=>{ctx.beginPath();p.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();ctx.fillStyle=fill;ctx.fill()};
 ctx.save();ctx.shadowColor="#1b37642e";ctx.shadowBlur=18;ctx.shadowOffsetY=11;poly(back,m.edge);ctx.restore();
 for(let i=0;i<ring.length;i++){const j=(i+1)%ring.length;poly([back[i],back[j],front[j],front[i]],m.edge)}
 const top=point(-radius,radius,depth/2),bottom=point(radius,-radius,depth/2);
 const fill=ctx.createLinearGradient(top[0],top[1],bottom[0],bottom[1]);if(m.id==="instagram"){fill.addColorStop(0,"#7661db");fill.addColorStop(.52,"#d62976");fill.addColorStop(1,"#f7a33c")}else{fill.addColorStop(0,m.color);fill.addColorStop(1,m.color)}
 poly(front,fill);ctx.strokeStyle="#ffffff50";ctx.lineWidth=1;ctx.stroke();
 const center=point(0,0,depth/2),right=point(1,0,depth/2),down=point(0,-1,depth/2);
 const img=images[m.i];if(img?.complete&&img.naturalWidth){ctx.save();ctx.transform(right[0]-center[0],right[1]-center[1],down[0]-center[0],down[1]-center[1],center[0],center[1]);ctx.drawImage(img,-.51,-.51,1.02,1.02);ctx.restore()}
 // Labels are screen-aligned below the visible card boundary, never
 // rotated or projected into a neighboring card.
 const allCorners=[...front,...back];
 const cardBottom=Math.max(...allCorners.map(([,y])=>y));
 const textY=Math.min((row+1)*h/2-9,cardBottom+21);
 const labelSize=Math.max(10,Math.min(13,w/33));
 ctx.font=`600 ${labelSize}px system-ui`;
 ctx.fillStyle=host!.closest(".bm-cinema-orbit")?"#e3edff":"#334155";ctx.textAlign="center";ctx.textBaseline="middle";
 ctx.fillText(m.name,cellX,textY,w*.42);
 }
 setReady(images.every(img=>img.complete&&img.naturalWidth>0));
 }
 function schedule(){if(!raf&&!dead)raf=requestAnimationFrame(draw)}
 function resize(){w=host!.clientWidth;h=host!.clientHeight;dpr=Math.min(devicePixelRatio||1,1.6);el!.width=Math.round(w*dpr);el!.height=Math.round(h*dpr);schedule()}
 function pointer(e:PointerEvent){const r=host!.getBoundingClientRect();px=(e.clientX-r.left)/r.width-.5;py=(e.clientY-r.top)/r.height-.5;schedule()}
 const ro=new ResizeObserver(resize);ro.observe(host);const mo=new MutationObserver(schedule);const site=host.closest(".bm-site");if(site)mo.observe(site,{attributes:true,attributeFilter:["data-cinema"]});
 host.addEventListener("pointermove",pointer,{passive:true});window.addEventListener("scroll",schedule,{passive:true});reduce.addEventListener("change",schedule);resize();
 return()=>{dead=true;cancelAnimationFrame(raf);ro.disconnect();mo.disconnect();host.removeEventListener("pointermove",pointer);window.removeEventListener("scroll",schedule);reduce.removeEventListener("change",schedule)};
 },[]);
 return <div ref={wrap} className="bm-real-social-scene" role="img" aria-label="Four evenly aligned 3D platform logos: Facebook, Instagram, LinkedIn and Bluesky" style={{position:"relative",height:"clamp(330px,36vw,470px)",width:"100%",minWidth:0}}><div className="bm-3d-source" aria-hidden="true" style={{position:"absolute",inset:0,display:"grid",gridTemplateColumns:"1fr 1fr",placeItems:"center",opacity:ready?0:1}}>{marks.map(m=><div key={m.id} style={{display:"grid",justifyItems:"center",gap:8,minWidth:0}}><div style={{background:m.color,color:"white",borderRadius:20,padding:16}}><SocialPlatformIcon platform={m.id} size={56}/></div><span style={{fontSize:12,fontWeight:600,color:"#334155"}}>{m.name}</span></div>)}</div><canvas ref={canvas} aria-hidden="true" style={{position:"absolute",inset:0,width:"100%",height:"100%",opacity:ready?1:0,pointerEvents:"none"}}/></div>
}
