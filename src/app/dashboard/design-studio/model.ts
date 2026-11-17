export type Kind="text"|"rect"|"ellipse"|"triangle"|"line"|"image"|"pen"|"star"|"polygon"|"diamond"|"heart"|"arrow"|"bubble"|"banner";
export type ShapeKind="rect"|"ellipse"|"triangle"|"star"|"polygon"|"diamond"|"heart"|"arrow"|"bubble"|"banner";
export const shapeKinds:ShapeKind[]=["rect","ellipse","triangle","star","polygon","diamond","heart","arrow","bubble","banner"];
export type MoveEffect="none"|"fade"|"rise"|"slide"|"zoom"|"spin";
export type Layer={id:string;kind:Kind;name:string;x:number;y:number;w:number;h:number;rotation:number;opacity:number;fill:string;stroke:string;strokeWidth:number;radius:number;text:string;font:string;fontSize:number;bold:boolean;italic:boolean;align:"start"|"middle"|"end";src:string;fit:"meet"|"slice";brightness:number;contrast:number;saturation:number;hidden:boolean;locked:boolean;points:number[][];gradient:"solid"|"linear"|"radial";gradientColor:string;gradientAngle:number;gradientOpacity:number;fade:"none"|"horizontal"|"vertical"|"radial";sides:number;innerRadius:number;closed:boolean;smooth:boolean;lineHeight:number;letterSpacing:number;underline:boolean;strokeDash:number;blur:number;warmth:number;shadow:number;imageZoom:number;imageX:number;imageY:number;flipX:boolean;flipY:boolean;frame:ShapeKind;groupId:string;bezier:boolean;handles:number[][];motionIn:MoveEffect;motionOut:MoveEffect;motionStart:number;motionEnd:number;motionSpeed:number;exposure:number;highlights:number;shadows:number;sharpness:number;hue:number;sepia:number};
export type Design={version:1;id:string;name:string;width:number;height:number;background:string;layers:Layer[];duration?:number};
export const fonts=["Arial","Georgia","Verdana","Trebuchet MS","Times New Roman","Courier New","Impact","Tahoma","Palatino Linotype","Garamond","Cambria","Calibri","Franklin Gothic Medium","Arial Black","serif","monospace","sans-serif"];
export const presets=[{name:"Square post",w:1080,h:1080},{name:"Portrait post",w:1080,h:1350},{name:"Story / reel cover",w:1080,h:1920},{name:"Landscape",w:1200,h:628},{name:"YouTube thumbnail",w:1280,h:720},{name:"A4 portrait",w:794,h:1123},{name:"A4 landscape",w:1123,h:794},{name:"LinkedIn landscape",w:1200,h:627},{name:"Pinterest pin",w:1000,h:1500},{name:"Facebook cover",w:1640,h:624}];
export const palette=["#ffffff","#101e3a","#315ee9","#56c9ef","#f4b95c","#e35c76","#38b98b","#161616"];
export const clamp=(n:number,min:number,max:number)=>Math.max(min,Math.min(max,n));
export function blank(w=1080,h=1080):Design{return{version:1,id:crypto.randomUUID(),name:"Untitled design",width:w,height:h,background:"#ffffff",layers:[],duration:6}}
export function layer(kind:Kind,p:Partial<Layer>={}):Layer{return{id:crypto.randomUUID(),kind,name:kind==="text"?"Text":kind==="image"?"Photo":kind[0].toUpperCase()+kind.slice(1),x:120,y:120,w:360,h:240,rotation:0,opacity:1,fill:kind==="text"?"#142642":"#315ee9",stroke:"#142642",strokeWidth:kind==="line"||kind==="pen"?6:0,radius:0,text:"Your text here",font:"Arial",fontSize:64,bold:false,italic:false,align:"start",src:"",fit:"slice",brightness:100,contrast:100,saturation:100,hidden:false,locked:false,points:[],gradient:"solid",gradientColor:"#66d5ef",gradientAngle:0,gradientOpacity:1,fade:"none",sides:5,innerRadius:.48,closed:false,smooth:true,lineHeight:1.15,letterSpacing:0,underline:false,strokeDash:0,blur:0,warmth:0,shadow:0,imageZoom:1,imageX:0,imageY:0,flipX:false,flipY:false,frame:"rect",groupId:"",bezier:false,handles:[],motionIn:"none",motionOut:"none",motionStart:0,motionEnd:0,motionSpeed:.7,exposure:0,highlights:0,shadows:0,sharpness:0,hue:0,sepia:0,...p}}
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
function validMotion(value:unknown):MoveEffect{return value==="fade"||value==="rise"||value==="slide"||value==="zoom"||value==="spin"?value:"none"}
const kinds=new Set<Kind>(["text","line","image","pen",...shapeKinds]);
const hex=(x:unknown,fallback:string)=>typeof x==="string"&&/^#[0-9a-f]{6}$/i.test(x)?x:fallback;
const num=(x:unknown,fallback:number,min:number,max:number)=>typeof x==="number"&&Number.isFinite(x)?clamp(x,min,max):fallback;
const str=(x:unknown,fallback:string,max:number)=>typeof x==="string"?x.slice(0,max):fallback;
export function validateDesign(raw:unknown,customFonts:string[]=[]):Design{
 if(!raw||typeof raw!=="object")throw Error("Invalid design file.");
 const d=raw as Partial<Design>;if(d.version!==1||!Array.isArray(d.layers)||d.layers.length>150)throw Error("Unsupported design file or too many layers.");
 const safe=blank(num(d.width,1080,64,4096),num(d.height,1080,64,4096));safe.name=str(d.name,"Imported design",100);safe.background=hex(d.background,"#ffffff");safe.width=Math.round(safe.width);safe.height=Math.round(safe.height);safe.duration=num(d.duration,6,2,20);
 const ids=new Set<string>();
 safe.layers=d.layers.map((l)=>{
  if(!l||typeof l!=="object"||!kinds.has(l.kind))throw Error("Unsupported layer.");
  const base=layer(l.kind);
  const id=typeof l.id==="string"&&/^[a-zA-Z0-9-]{1,80}$/.test(l.id)&&!ids.has(l.id)?l.id:base.id;ids.add(id);
  const src=typeof l.src==="string"&&l.src.length<=8_000_000&&/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(l.src)?l.src:"";
  if(l.kind==="image"&&!src)throw Error("Invalid embedded photo.");
  return{...base,id,name:str(l.name,base.name,100),x:num(l.x,0,-8192,8192),y:num(l.y,0,-8192,8192),w:num(l.w,100,1,8192),h:num(l.h,100,1,8192),rotation:num(l.rotation,0,-3600,3600),opacity:num(l.opacity,1,0,1),motionIn:validMotion(l.motionIn),motionOut:validMotion(l.motionOut),motionStart:num(l.motionStart,0,0,20),motionEnd:num(l.motionEnd,0,0,20),motionSpeed:num(l.motionSpeed,.7,.15,3),exposure:num(l.exposure,0,-2,2),highlights:num(l.highlights,0,-100,100),shadows:num(l.shadows,0,-100,100),sharpness:num(l.sharpness,0,0,100),hue:num(l.hue,0,-180,180),sepia:num(l.sepia,0,0,100),fill:hex(l.fill,base.fill),stroke:hex(l.stroke,base.stroke),strokeWidth:num(l.strokeWidth,0,0,100),radius:num(l.radius,0,0,4096),text:str(l.text,"",4000),font:fonts.includes(l.font)||customFonts.includes(l.font)?l.font:"Arial",fontSize:num(l.fontSize,64,4,1024),bold:l.bold===true,italic:l.italic===true,align:l.align==="middle"||l.align==="end"?l.align:"start",src,frame:shapeKinds.includes(l.frame)?l.frame:"rect",groupId:typeof l.groupId==="string"&&/^[a-zA-Z0-9-]{1,80}$/.test(l.groupId)?l.groupId:"",bezier:l.bezier===true,handles:Array.isArray(l.handles)?l.handles.slice(0,4000).map(h=>Array.isArray(h)&&h.length===4&&h.every(v=>typeof v==="number"&&Number.isFinite(v))?h.map(v=>clamp(v,-3,3)):[0,0,0,0]):[],gradient:l.gradient==="linear"||l.gradient==="radial"?l.gradient:"solid",gradientColor:hex(l.gradientColor,base.gradientColor),gradientAngle:num(l.gradientAngle,0,0,360),gradientOpacity:num(l.gradientOpacity,1,0,1),fade:l.fade==="horizontal"||l.fade==="vertical"||l.fade==="radial"?l.fade:"none",sides:Math.round(num(l.sides,5,3,16)),innerRadius:num(l.innerRadius,.48,.12,.9),closed:l.closed===true,smooth:l.smooth!==false,lineHeight:num(l.lineHeight,1.15,.7,2.5),letterSpacing:num(l.letterSpacing,0,-20,100),underline:l.underline===true,strokeDash:num(l.strokeDash,0,0,100),blur:num(l.blur,0,0,30),warmth:num(l.warmth,0,-100,100),shadow:num(l.shadow,0,0,50),imageZoom:num(l.imageZoom,1,1,4),imageX:num(l.imageX,0,-100,100),imageY:num(l.imageY,0,-100,100),flipX:l.flipX===true,flipY:l.flipY===true,fit:l.fit==="meet"?"meet":"slice",brightness:num(l.brightness,100,0,200),contrast:num(l.contrast,100,0,200),saturation:num(l.saturation,100,0,200),hidden:l.hidden===true,locked:l.locked===true,points:Array.isArray(l.points)?l.points.slice(0,4000).filter(p=>Array.isArray(p)&&p.length===2&&p.every(v=>typeof v==="number"&&Number.isFinite(v))).map(p=>p.map(v=>clamp(v,0,1))):[]}
 });
 return safe;
}

/** Paths share a unit coordinate system so each shape remains resizable and can become an image frame. */
export function shapePath(kind:ShapeKind,w:number,h:number,sides=5,inner=.48,radius=0):string{
 const x=w/2,y=h/2;
 if(kind==="ellipse")return "M"+x+" 0 A"+x+" "+y+" 0 1 1 "+x+" "+h+" A"+x+" "+y+" 0 1 1 "+x+" 0Z";
 if(kind==="rect"){const r=Math.min(Math.max(0,radius),x,y);return "M"+r+" 0 H"+(w-r)+" Q"+w+" 0 "+w+" "+r+" V"+(h-r)+" Q"+w+" "+h+" "+(w-r)+" "+h+" H"+r+" Q0 "+h+" 0 "+(h-r)+" V"+r+" Q0 0 "+r+" 0Z"}
 if(kind==="triangle")return "M"+x+" 0 L"+w+" "+h+" H0Z";
 if(kind==="diamond")return "M"+x+" 0 L"+w+" "+y+" "+x+" "+h+" 0 "+y+"Z";
 if(kind==="heart")return "M"+x+" "+h+" C"+(w*.38)+" "+(h*.78)+" 0 "+(h*.48)+" 0 "+(h*.28)+" C0 0 "+(w*.35)+" "+(-h*.04)+" "+x+" "+(h*.22)+" C"+(w*.65)+" "+(-h*.04)+" "+w+" 0 "+w+" "+(h*.28)+" C"+w+" "+(h*.48)+" "+(w*.62)+" "+(h*.78)+" "+x+" "+h+"Z";
 if(kind==="arrow")return "M0 "+(h*.27)+" H"+(w*.58)+" V0 L"+w+" "+y+" "+(w*.58)+" "+h+" V"+(h*.73)+" H0Z";
 if(kind==="bubble")return "M"+(w*.12)+" 0 H"+(w*.88)+" Q"+w+" 0 "+w+" "+(h*.12)+" V"+(h*.64)+" Q"+w+" "+(h*.78)+" "+(w*.88)+" "+(h*.78)+" H"+(w*.38)+" L"+(w*.18)+" "+h+" V"+(h*.78)+" H"+(w*.12)+" Q0 "+(h*.78)+" 0 "+(h*.64)+" V"+(h*.12)+" Q0 0 "+(w*.12)+" 0Z";
 if(kind==="banner")return "M0 0 H"+w+" L"+(w*.86)+" "+y+" "+w+" "+h+" H0 L"+(w*.14)+" "+y+"Z";
 const n=Math.round(clamp(sides,3,16)),count=kind==="star"?n*2:n;
 return Array.from({length:count},(_,i)=>{const a=-Math.PI/2+i*2*Math.PI/count;const r=kind==="star"&&i%2?clamp(inner,.12,.9):1;return (i?"L":"M")+(x+Math.cos(a)*x*r)+" "+(y+Math.sin(a)*y*r)}).join(" ")+"Z"
}
export function penPath(points:number[][],w:number,h:number,closed=false,smooth=false,handles?:number[][]):string{
 const p=points.map(([x,y])=>[x*w,y*h]);if(!p.length)return "";let d="M"+p[0].join(" ");
 if(handles){const count=closed?p.length:p.length-1;for(let i=0;i<count;i++){const j=(i+1)%p.length,a=p[i],b=p[j],ha=handles[i]??[0,0,0,0],hb=handles[j]??[0,0,0,0];d+=" C"+[a[0]+ha[2]*w,a[1]+ha[3]*h,b[0]+hb[0]*w,b[1]+hb[1]*h,b[0],b[1]].join(" ")}return d+(closed?" Z":"")}
 if(smooth&&p.length>2){for(let i=1;i<p.length-1;i++){const a=p[i],b=p[i+1];d+=" Q"+a.join(" ")+" "+[(a[0]+b[0])/2,(a[1]+b[1])/2].join(" ")}d+=" L"+p[p.length-1].join(" ")}
 else for(const a of p.slice(1))d+=" L"+a.join(" ");
 return d+(closed?" Z":"");
}

/** Groups are flat, not nested; locked/hidden objects cannot be accidentally moved. */
export function selectedGroupIds(layers:Layer[],id:string):string[]{const l=layers.find(a=>a.id===id);if(!l||l.hidden||l.locked)return[];return l.groupId?layers.filter(a=>a.groupId===l.groupId&&!a.hidden&&!a.locked).map(a=>a.id):[id]}
export function setLayerGroup(layers:Layer[],ids:string[],groupId:string){const wanted=new Set(ids);return layers.map(l=>wanted.has(l.id)&&!l.locked?{...l,groupId}:l)}
