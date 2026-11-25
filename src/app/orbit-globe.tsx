"use client";

import { useEffect, useRef } from "react";
import styles from "./home.module.css";

const continents = [
  [[-168,66],[-142,71],[-108,74],[-82,68],[-55,53],[-67,45],[-80,31],[-92,18],[-81,9],[-99,17],[-118,32],[-127,48],[-150,58]],
  [[-81,11],[-65,12],[-47,2],[-35,-7],[-48,-27],[-68,-55],[-76,-38],[-79,-9]],
  [[-18,29],[-7,36],[11,37],[32,31],[36,15],[51,12],[42,-1],[36,-18],[25,-35],[17,-34],[10,-13],[8,4],[-10,5],[-17,16]],
  [[-10,36],[-10,44],[3,51],[5,58],[23,71],[33,60],[58,70],[96,77],[143,66],[174,62],[161,49],[136,44],[123,31],[109,20],[105,7],[94,17],[79,7],[69,24],[55,25],[48,13],[39,15],[32,32],[17,39],[11,36]],
  [[112,-22],[114,-34],[133,-35],[151,-38],[154,-27],[145,-12],[132,-12],[124,-17]],
  [[-73,60],[-51,83],[-22,82],[-20,70],[-44,59]]
];
function onLand(x:number,y:number) {
  return continents.some(poly=>{
    let inside=false;
    for(let i=0,j=poly.length-1;i<poly.length;j=i++){
      const [a,b]=poly[i], [c,d]=poly[j];
      if((b>y)!==(d>y) && x<(c-a)*(y-b)/(d-b)+a) inside=!inside;
    }
    return inside;
  });
}
const rad=Math.PI/180;
const point=(lat:number,lon:number)=>[Math.cos(lat*rad)*Math.sin(lon*rad),Math.sin(lat*rad),Math.cos(lat*rad)*Math.cos(lon*rad)];
const land:number[][]=[];
for(let lat=-54;lat<82;lat+=4) for(let lon=-180;lon<180;lon+=4/Math.cos(lat*rad)) if(onLand(lon,lat)) land.push(point(lat,lon));
const wires:number[][][]=[];
for(let lat=-60;lat<=60;lat+=20) wires.push(Array.from({length:91},(_,i)=>point(lat,i*4)));
for(let lon=0;lon<360;lon+=30) wires.push(Array.from({length:61},(_,i)=>point(-90+i*3,lon)));

export default function OrbitGlobe(){
  const ref=useRef<HTMLCanvasElement>(null);
  useEffect(()=>{
    const canvas=ref.current;
    if(!canvas) return;
    const ctx=canvas.getContext("2d");
    if(!ctx) return;
    const reduced=matchMedia("(prefers-reduced-motion: reduce)");
    let visible=true,frame=0,last=0,angle=-.35;
    function draw(){
      if(!canvas || !ctx) return;
      const size=Math.max(1,Math.round(canvas.clientWidth*Math.min(devicePixelRatio,2)));
      if(canvas.width!==size || canvas.height!==size) canvas.width=canvas.height=size;
      ctx.setTransform(size/400,0,0,size/400,0,0);
      ctx.clearRect(0,0,400,400);
      const co=Math.cos(angle),si=Math.sin(angle);
      function project([x,y,z]:number[]){
        const depth=z*co-x*si, horizontal=x*co+z*si;
        return [200+196*(horizontal*.978+y*.208),200+196*(horizontal*.208-y*.978),depth];
      }
      ctx.strokeStyle="rgba(183,216,255,.45)";ctx.lineWidth=.85;
      ctx.beginPath();
      for(const wire of wires){
        let pen=false;
        for(const p of wire){const [x,y,z]=project(p);if(z<0){pen=false;continue}if(pen)ctx.lineTo(x,y);else ctx.moveTo(x,y);pen=true}
      }
      ctx.stroke();
      ctx.fillStyle="#f4cf76";ctx.beginPath();
      for(const p of land){const [x,y,z]=project(p);if(z<=0)continue;const radius=.75+1.15*z;ctx.moveTo(x+radius,y);ctx.arc(x,y,radius,0,Math.PI*2)}
      ctx.fill();
    }
    function tick(time:number){
      if(!last||time-last>=32){angle+=last?Math.min(64,time-last)*.00023:0;last=time;draw()}
      frame=requestAnimationFrame(tick);
    }
    function sync(){cancelAnimationFrame(frame);last=0;draw();if(visible&&!document.hidden&&!reduced.matches)frame=requestAnimationFrame(tick)}
    const observer=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;sync()});
    observer.observe(canvas);
    const resize=new ResizeObserver(draw);resize.observe(canvas);
    reduced.addEventListener("change",sync);document.addEventListener("visibilitychange",sync);sync();
    return ()=>{cancelAnimationFrame(frame);observer.disconnect();resize.disconnect();reduced.removeEventListener("change",sync);document.removeEventListener("visibilitychange",sync)};
  },[]);
  return <div className={styles.orbit} aria-hidden="true"><canvas ref={ref}/></div>;
}
