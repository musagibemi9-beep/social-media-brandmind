export type Kind="text"|"rect"|"ellipse"|"triangle"|"line"|"image"|"pen";
export type Layer={id:string;kind:Kind;name:string;x:number;y:number;w:number;h:number;rotation:number;opacity:number;fill:string;stroke:string;strokeWidth:number;radius:number;text:string;font:string;fontSize:number;bold:boolean;italic:boolean;align:"start"|"middle"|"end";src:string;fit:"meet"|"slice";brightness:number;contrast:number;saturation:number;hidden:boolean;locked:boolean;points:number[][]};
export type Design={version:1;id:string;name:string;width:number;height:number;background:string;layers:Layer[]};
export const fonts=["Arial","Georgia","Verdana","Trebuchet MS","Times New Roman","Courier New","sans-serif"];
export const presets=[{name:"Square post",w:1080,h:1080},{name:"Portrait post",w:1080,h:1350},{name:"Story / reel cover",w:1080,h:1920},{name:"Landscape",w:1200,h:628},{name:"YouTube thumbnail",w:1280,h:720},{name:"A4 portrait",w:794,h:1123}];
export const palette=["#ffffff","#101e3a","#315ee9","#56c9ef","#f4b95c","#e35c76","#38b98b","#161616"];
export const clamp=(n:number,min:number,max:number)=>Math.max(min,Math.min(max,n));
export function blank(w=1080,h=1080):Design{return{version:1,id:crypto.randomUUID(),name:"Untitled design",width:w,height:h,background:"#ffffff",layers:[]}}
export function layer(kind:Kind,p:Partial<Layer>={}):Layer{return{id:crypto.randomUUID(),kind,name:kind==="text"?"Text":kind==="image"?"Photo":kind[0].toUpperCase()+kind.slice(1),x:120,y:120,w:360,h:240,rotation:0,opacity:1,fill:kind==="text"?"#142642":"#315ee9",stroke:"#142642",strokeWidth:kind==="line"||kind==="pen"?6:0,radius:0,text:"Your text here",font:"Arial",fontSize:64,bold:false,italic:false,align:"start",src:"",fit:"slice",brightness:100,contrast:100,saturation:100,hidden:false,locked:false,points:[],...p}}
export function resizeDesign(d:Design,width:number,height:number,scale=true):Design{const w=clamp(Math.round(width),64,4096),h=clamp(Math.round(height),64,4096),sx=w/d.width,sy=h/d.height;return{...d,width:w,height:h,layers:scale?d.layers.map(l=>({...l,x:l.x*sx,y:l.y*sy,w:l.w*sx,h:l.h*sy,fontSize:l.fontSize*Math.min(sx,sy),strokeWidth:l.strokeWidth*Math.min(sx,sy),radius:l.radius*Math.min(sx,sy)})):d.layers}}
export function reorder(layers:Layer[],id:string,dir:number){const i=layers.findIndex(l=>l.id===id),j=i+dir;if(i<0||j<0||j>=layers.length)return layers;const next=[...layers];[next[i],next[j]]=[next[j],next[i]];return next}
export function alignLayer(l:Layer,d:Design,edge:string):Layer{switch(edge){case"left":return{...l,x:0};case"center":return{...l,x:(d.width-l.w)/2};case"right":return{...l,x:d.width-l.w};case"top":return{...l,y:0};case"middle":return{...l,y:(d.height-l.h)/2};case"bottom":return{...l,y:d.height-l.h};default:return l}}
export const templateNames=["Minimal announcement","Bold promotion","Quote card","Editorial story","Blank design"] as const;
export function template(name:string,w=1080,h=1080):Design{
 const d=blank(w,h);if(name==="Blank design")return d;const k=Math.min(w,h)/1080;
 const box=(kind:Kind,p:Partial<Layer>)=>layer(kind,p);
 const title=(text:string,x:number,y:number,size:number,fill="#ffffff")=>box("text",{text,x,y,w:w-x-60*k,h:210*k,fontSize:size*k,fill,bold:true,name:"Headline"});
 const sub=(text:string,x:number,y:number,fill="#bcd6ff")=>box("text",{text,x,y,w:w-x-55*k,h:100*k,fontSize:32*k,fill,name:"Supporting text"});
 if(name==="Bold promotion"){d.background="#f4c15d";d.layers=[box("rect",{x:w*.53,y:-h*.06,w:w*.6,h:h*1.12,fill:"#14264e",rotation:-15}),box("ellipse",{x:w*.65,y:h*.22,w:300*k,h:300*k,fill:"#447cf5"}),title("Make it\nhappen.",w*.08,h*.22,100,"#14264e"),sub("Your next big announcement",w*.08,h*.65,"#14264e")]}
 else if(name==="Quote card"){d.background="#f0f3f8";d.layers=[box("rect",{x:w*.08,y:h*.08,w:w*.84,h:h*.84,fill:"#ffffff",radius:30*k}),title("“",w*.14,h*.12,132,"#315ee9"),title("Create something\nworth sharing.",w*.14,h*.33,67,"#142642"),sub("— YOUR BRAND",w*.14,h*.77,"#315ee9")]}
 else if(name==="Editorial story"){d.background="#132c47";d.layers=[box("rect",{x:w*.08,y:h*.08,w:w*.84,h:h*.48,fill:"#527aa7",radius:20*k,name:"Photo placeholder"}),title("Your story\nstarts here.",w*.08,h*.62,80),sub("ADD YOUR MESSAGE",w*.08,h*.89)]}
 else{d.background="#10294b";d.layers=[box("ellipse",{x:w*.65,y:-h*.1,w:w*.5,h:w*.5,fill:"#315ee9",opacity:.85}),box("ellipse",{x:w*.75,y:h*.19,w:w*.4,h:w*.4,fill:"#64cee8",opacity:.8}),title("Something\nnew is here.",w*.08,h*.29,90),sub("YOUR BRAND   /   ANNOUNCEMENT",w*.08,h*.13),sub("Discover what comes next.",w*.08,h*.76)]}
 d.name=name;return d;
}
const kinds=new Set<Kind>(["text","rect","ellipse","triangle","line","image","pen"]);
const hex=(x:unknown,fallback:string)=>typeof x==="string"&&/^#[0-9a-f]{6}$/i.test(x)?x:fallback;
const num=(x:unknown,fallback:number,min:number,max:number)=>typeof x==="number"&&Number.isFinite(x)?clamp(x,min,max):fallback;
const str=(x:unknown,fallback:string,max:number)=>typeof x==="string"?x.slice(0,max):fallback;
export function validateDesign(raw:unknown):Design{
 if(!raw||typeof raw!=="object")throw Error("Invalid design file.");
 const d=raw as Partial<Design>;if(d.version!==1||!Array.isArray(d.layers)||d.layers.length>150)throw Error("Unsupported design file or too many layers.");
 const safe=blank(num(d.width,1080,64,4096),num(d.height,1080,64,4096));safe.name=str(d.name,"Imported design",100);safe.background=hex(d.background,"#ffffff");safe.width=Math.round(safe.width);safe.height=Math.round(safe.height);
 const ids=new Set<string>();
 safe.layers=d.layers.map((l)=>{
  if(!l||typeof l!=="object"||!kinds.has(l.kind))throw Error("Unsupported layer.");
  const base=layer(l.kind);
  const id=typeof l.id==="string"&&/^[a-zA-Z0-9-]{1,80}$/.test(l.id)&&!ids.has(l.id)?l.id:base.id;ids.add(id);
  const src=typeof l.src==="string"&&l.src.length<=8_000_000&&/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(l.src)?l.src:"";
  if(l.kind==="image"&&!src)throw Error("Invalid embedded photo.");
  return{...base,id,name:str(l.name,base.name,100),x:num(l.x,0,-8192,8192),y:num(l.y,0,-8192,8192),w:num(l.w,100,1,8192),h:num(l.h,100,1,8192),rotation:num(l.rotation,0,-3600,3600),opacity:num(l.opacity,1,0,1),fill:hex(l.fill,base.fill),stroke:hex(l.stroke,base.stroke),strokeWidth:num(l.strokeWidth,0,0,100),radius:num(l.radius,0,0,4096),text:str(l.text,"",4000),font:fonts.includes(l.font)?l.font:"Arial",fontSize:num(l.fontSize,64,4,1024),bold:l.bold===true,italic:l.italic===true,align:l.align==="middle"||l.align==="end"?l.align:"start",src,fit:l.fit==="meet"?"meet":"slice",brightness:num(l.brightness,100,0,200),contrast:num(l.contrast,100,0,200),saturation:num(l.saturation,100,0,200),hidden:l.hidden===true,locked:l.locked===true,points:Array.isArray(l.points)?l.points.slice(0,4000).filter(p=>Array.isArray(p)&&p.length===2&&p.every(v=>typeof v==="number"&&Number.isFinite(v))).map(p=>p.map(v=>clamp(v,0,1))):[]}
 });
 return safe;
}
