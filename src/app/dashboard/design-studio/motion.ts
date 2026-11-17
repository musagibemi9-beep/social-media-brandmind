import type {Design,Layer,MoveEffect} from "./model";
export const effects:MoveEffect[]=["none","fade","rise","slide","zoom","spin"];
export const durationOf=(d:Design)=>Math.max(2,Math.min(20,d.duration??6));
const bound=(x:number,a:number,b:number)=>Math.max(a,Math.min(b,x));
export function layerWindow(l:Layer,duration:number){const start=bound(l.motionStart??0,0,Math.max(0,duration-.1));return {start,end:bound(l.motionEnd||duration,start+.1,duration)}}
export type Pose={x:number;y:number;scale:number;rotation:number;alpha:number};
function effectPose(effect:MoveEffect,p:number,unit:number):Pose{
 const r=1-(1-bound(p,0,1))**3;
 return {x:effect==="slide"?-unit*.16*(1-r):0,y:effect==="rise"?unit*.13*(1-r):0,scale:effect==="zoom"?.68+.32*r:1,rotation:effect==="spin"?-22*(1-r):0,alpha:effect==="none"?1:r};
}
export function layerPose(l:Layer,t:number,d:Design):Pose{
 const {start,end}=layerWindow(l,durationOf(d)),neutral={x:0,y:0,scale:1,rotation:0,alpha:1};
 if(t<start||t>end)return {...neutral,alpha:0};
 const speed=Math.max(.15,Math.min(l.motionSpeed??.7,(end-start)/2)),unit=Math.min(d.width,d.height);
 if(t<start+speed&&l.motionIn!=="none")return effectPose(l.motionIn??"none",(t-start)/speed,unit);
 if(t>end-speed&&l.motionOut!=="none")return effectPose(l.motionOut??"none",(end-t)/speed,unit);
 return neutral;
}
export function poseTransform(l:Layer,p:Pose){const x=l.x+l.w/2,y=l.y+l.h/2;return "translate("+p.x+" "+p.y+") translate("+x+" "+y+") rotate("+p.rotation+") scale("+p.scale+") translate("+(-x)+" "+(-y)+")"}
/** Fit/fill all existing geometry uniformly; no stretched faces or distorted typography. */
export function smartResize(d:Design,width:number,height:number,mode:"fit"|"fill"|"stretch"="fit"):Design{
 const w=bound(Math.round(width),64,4096),h=bound(Math.round(height),64,4096),sx=w/d.width,sy=h/d.height;
 const k=mode==="fill"?Math.max(sx,sy):Math.min(sx,sy),ax=mode==="stretch"?sx:k,ay=mode==="stretch"?sy:k,metric=Math.min(ax,ay);
 const dx=(w-d.width*ax)/2,dy=(h-d.height*ay)/2;
 return {...d,width:w,height:h,layers:d.layers.map(l=>({...l,x:l.x*ax+dx,y:l.y*ay+dy,w:l.w*ax,h:l.h*ay,fontSize:l.fontSize*metric,strokeWidth:l.strokeWidth*metric,radius:l.radius*metric,blur:l.blur*metric,shadow:l.shadow*metric,letterSpacing:l.letterSpacing*metric,strokeDash:l.strokeDash*metric}))};
}
export function toneValues(highlights:number,shadows:number){
 return Array.from({length:9},(_,i)=>{const x=i/8;return bound(x+(shadows/100)*Math.sin(Math.PI*x)*(1-x)*.34+(highlights/100)*Math.sin(Math.PI*x)*x*.34,0,1).toFixed(4)}).join(" ");
}
export function sepiaValues(amount:number){const t=bound(amount/100,0,1);const a=[.393,.769,.189,0,0,.349,.686,.168,0,0,.272,.534,.131,0,0,0,0,0,1,0];return a.map((v,i)=>(v*t+([0,6,12,18].includes(i)?1-t:0)).toFixed(4)).join(" ")}
export const photoLooks=[{name:"Original",brightness:100,contrast:100,saturation:100,warmth:0,exposure:0,highlights:0,shadows:0,sharpness:0,hue:0,sepia:0},{name:"Vivid",brightness:103,contrast:115,saturation:130,warmth:6,exposure:0,highlights:0,shadows:6,sharpness:18,hue:0,sepia:0},{name:"Editorial",brightness:100,contrast:112,saturation:82,warmth:0,exposure:.05,highlights:-15,shadows:16,sharpness:12,hue:0,sepia:0},{name:"Warm film",brightness:102,contrast:95,saturation:85,warmth:24,exposure:.08,highlights:-12,shadows:20,sharpness:0,hue:0,sepia:24},{name:"Monochrome",brightness:100,contrast:118,saturation:0,warmth:0,exposure:0,highlights:8,shadows:-8,sharpness:15,hue:0,sepia:0},{name:"Cool",brightness:100,contrast:110,saturation:92,warmth:-24,exposure:0,highlights:-10,shadows:10,sharpness:8,hue:0,sepia:0}];
