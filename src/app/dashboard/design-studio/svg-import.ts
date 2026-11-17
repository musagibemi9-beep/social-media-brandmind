import {blank,layer,clamp,fonts,validateDesign,type Layer,type Design} from "./model";
/** Subset importer: never mount SVG markup, scripts, links, remote resources or CSS. */
type Pt=[number,number];
type Curve={points:Pt[];handles:number[][];closed:boolean};
export function simplePath(input:string):Curve{
 if(input.length>50000||/[^MLHVQCZ0-9\.\-\+eE,\s]/.test(input))throw Error("Unsupported SVG path commands.");
 const tokens=input.match(/[MLHVQCZ]|[-+]?(?:\d*\.?\d+)(?:[eE][-+]?\d+)?/g)??[];
 if(tokens.length>18000||tokens[0]!=="M")throw Error("Unsupported path.");
 let i=0,cmd="",current:Pt=[0,0],closed=false;const points:Pt[]=[],handles:number[][]=[];
 const n=()=>{const v=tokens[i++];if(v===undefined||/^[MLHVQCZ]$/.test(v))throw Error("Incomplete path.");const x=Number(v);if(!Number.isFinite(x)||Math.abs(x)>100000)throw Error("Invalid path coordinate.");return x};
 const pt=():Pt=>[n(),n()];
 const append=(p:Pt,hin:Pt=[0,0])=>{points.push(p);handles.push([hin[0],hin[1],0,0]);current=p};
 while(i<tokens.length){
  if(/^[MLHVQCZ]$/.test(tokens[i]))cmd=tokens[i++];
  if(cmd==="Z"){closed=true;if(i!==tokens.length)throw Error("Multiple subpaths are not supported.");break}
  if(cmd==="M"){if(points.length)throw Error("Multiple subpaths are not supported.");append(pt());cmd="L";continue}
  if(!points.length||points.length>2000)throw Error("Unsupported path size.");
  if(cmd==="L")append(pt());
  else if(cmd==="H")append([n(),current[1]]);
  else if(cmd==="V")append([current[0],n()]);
  else if(cmd==="C"){const a=pt(),b=pt(),p=pt(),prev=handles[handles.length-1];prev[2]=a[0]-current[0];prev[3]=a[1]-current[1];append(p,[b[0]-p[0],b[1]-p[1]])}
  else if(cmd==="Q"){const a=pt(),p=pt(),prev=handles[handles.length-1];prev[2]=(a[0]-current[0])*2/3;prev[3]=(a[1]-current[1])*2/3;append(p,[(a[0]-p[0])*2/3,(a[1]-p[1])*2/3])}
  else throw Error("Unsupported path command.");
 }
 if(points.length<2)throw Error("Path needs at least two points.");return {points,handles,closed};
}
const named:Record<string,string>={black:"#000000",white:"#ffffff",red:"#ff0000",blue:"#0000ff",green:"#008000",yellow:"#ffff00",gray:"#808080",grey:"#808080",orange:"#ffa500",purple:"#800080",navy:"#000080"};
function color(v:string|null,fallback:string){if(v===null)return fallback;if(v==="none")return "none";if(/^#[a-f0-9]{6}$/i.test(v))return v;if(/^#[a-f0-9]{3}$/i.test(v))return "#"+v.slice(1).split("").map(c=>c+c).join("");if(named[v.toLowerCase()])return named[v.toLowerCase()];throw Error("Unsupported color");}
function number(v:string|null,fallback=0){if(v===null||v==="")return fallback;if(!/^[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?(?:px)?$/.test(v.trim()))throw Error("Unsupported units");const n=Number(v.trim().replace(/px$/,""));if(!Number.isFinite(n)||Math.abs(n)>100000)throw Error("Invalid coordinate");return n}
function finiteVector(v:string){if(!/^[\d+\-eE.,\s]+$/.test(v))throw Error("Invalid coordinates.");const p=v.trim().split(/[,\s]+/).map(Number);if(p.some(a=>!Number.isFinite(a)||Math.abs(a)>100000))throw Error("Invalid coordinates.");return p}
export function importSvg(source:string,name:string):{design:Design;skipped:number}{
 if(source.length>2_000_000||/<!DOCTYPE|<!ENTITY/i.test(source))throw Error("SVG is too large or contains unsupported declarations.");
 const doc=new DOMParser().parseFromString(source,"image/svg+xml"),root=doc.documentElement;
 if(root.localName!=="svg"||root.namespaceURI!=="http://www.w3.org/2000/svg"||doc.querySelector("parsererror"))throw Error("Invalid SVG file.");
 const vb=root.getAttribute("viewBox");const view=vb?finiteVector(vb):[0,0,number(root.getAttribute("width"),1080),number(root.getAttribute("height"),1080)];
 if(view.length!==4||view[2]<=0||view[3]<=0)throw Error("Invalid SVG viewBox.");
 const factor=Math.min(1,4096/Math.max(view[2],view[3]));const w=clamp(Math.round(view[2]*factor),64,4096),h=clamp(Math.round(view[3]*factor),64,4096);
 const sx=w/view[2],sy=h/view[3],x=(v:number)=>(v-view[0])*sx,y=(v:number)=>(v-view[1])*sy;
 const d=blank(w,h);d.name=name.slice(0,100);let skipped=0;
 const visit=(el:Element,inherit:Record<string,string>,depth=0)=>{
  if(depth>12||d.layers.length>=150||el.namespaceURI!=="http://www.w3.org/2000/svg"){skipped++;return}
  const kind=el.localName;const attrs={...inherit};for(const k of ["fill","stroke","stroke-width","opacity","font-family","font-size","font-weight","font-style","text-anchor"]){const v=el.getAttribute(k);if(v!==null)attrs[k]=v}
  // Complex effects and transformations must be deliberately re-created, not silently embedded.
  if(["transform","style","class","clip-path","mask","filter","fill-opacity","stroke-opacity","stroke-dasharray"].some(k=>el.hasAttribute(k))){skipped++;return}
  if(kind==="g"){for(const child of Array.from(el.children))visit(child,attrs,depth+1);return}
  if(["title","desc","metadata"].includes(kind))return;
  if(!["rect","circle","ellipse","line","polygon","polyline","path","text","image"].includes(kind)){skipped++;return}
  try{
   const get=(k:string,f=0)=>number(el.getAttribute(k),f);
   const fill=color(attrs.fill??null,"#000000"),stroke=color(attrs.stroke??null,"none");
   const common:Partial<Layer>={name:kind,fill:fill==="none"?"#ffffff":fill,stroke:stroke==="none"?"#000000":stroke,strokeWidth:stroke==="none"?0:clamp(number(attrs["stroke-width"]??null,1)*Math.min(sx,sy),0,100),opacity:clamp(number(attrs.opacity??null,1),0,1)};
   const curve=(c:Curve)=>{
    const all=c.points.flatMap((p,i)=>{const h=c.handles[i]??[0,0,0,0];return[p,[p[0]+h[0],p[1]+h[1]],[p[0]+h[2],p[1]+h[3]]]});
    const minX=Math.min(...all.map(p=>p[0])),minY=Math.min(...all.map(p=>p[1])),ww=Math.max(1,Math.max(...all.map(p=>p[0]))-minX),hh=Math.max(1,Math.max(...all.map(p=>p[1]))-minY);
    if(c.closed&&fill==="none"&&common.strokeWidth===0)throw Error("Invisible shape");
    d.layers.push(layer("pen",{...common,x:x(minX),y:y(minY),w:ww*sx,h:hh*sy,points:c.points.map(p=>[(p[0]-minX)/ww,(p[1]-minY)/hh]),handles:c.handles.map(a=>[a[0]/ww,a[1]/hh,a[2]/ww,a[3]/hh]),bezier:c.handles.some(a=>a.some(v=>v!==0)),closed:c.closed&&fill!=="none",smooth:false,fill:common.fill}));
   };
   if(kind==="rect"){if(fill==="none")throw Error("Unfilled rect unsupported");d.layers.push(layer("rect",{...common,x:x(get("x")),y:y(get("y")),w:get("width")*sx,h:get("height")*sy,radius:get("rx")*Math.min(sx,sy)}))}
   else if(kind==="circle"||kind==="ellipse"){if(fill==="none")throw Error("Unfilled ellipse unsupported");const rx=kind==="circle"?get("r"):get("rx"),ry=kind==="circle"?get("r"):get("ry");d.layers.push(layer("ellipse",{...common,x:x(get("cx")-rx),y:y(get("cy")-ry),w:2*rx*sx,h:2*ry*sy}))}
   else if(kind==="line")curve({points:[[get("x1"),get("y1")],[get("x2"),get("y2")]],handles:[[0,0,0,0],[0,0,0,0]],closed:false});
   else if(kind==="path"){const c=simplePath(el.getAttribute("d")??"");if(c.closed&&fill==="none") {c.points.push(c.points[0]);c.handles.push(c.handles[0])} curve(c)}
   else if(kind==="polygon"||kind==="polyline"){const coords=finiteVector(el.getAttribute("points")??"");if(coords.length<4||coords.length%2||coords.length>4000)throw Error("Invalid points");const points:Pt[]=[];for(let i=0;i<coords.length;i+=2)points.push([coords[i],coords[i+1]]);if(kind==="polygon"&&fill==="none")points.push(points[0]);curve({points,handles:points.map(()=>[0,0,0,0]),closed:kind==="polygon"})}
   else if(kind==="text"){if(el.children.length||fill==="none")throw Error("Complex text");const size=number(attrs["font-size"]??null,32)*sy,anchor=attrs["text-anchor"]==="middle"?"middle":attrs["text-anchor"]==="end"?"end":"start",txt=(el.textContent??"").slice(0,4000),width=Math.max(size,Math.min(w,txt.length*size*.65));const tx=x(get("x"))-(anchor==="middle"?width/2:anchor==="end"?width:0);d.layers.push(layer("text",{...common,text:txt,x:tx,y:y(get("y"))-size,w:width,h:size*1.4,fontSize:size,font:fonts.includes(attrs["font-family"])?attrs["font-family"]:"Arial",bold:attrs["font-weight"]==="bold"||Number(attrs["font-weight"])>=600,italic:attrs["font-style"]==="italic",align:anchor}))}
   else if(kind==="image"){const src=el.getAttribute("href")??el.getAttributeNS("http://www.w3.org/1999/xlink","href")??"";if(src.length>1_800_000||!/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(src))throw Error("Only embedded raster images");d.layers.push(layer("image",{...common,src,x:x(get("x")),y:y(get("y")),w:get("width")*sx,h:get("height")*sy,fit:"meet"}))}
  }catch{skipped++}
 };
 for(const child of Array.from(root.children))visit(child,{});
 if(!d.layers.length)throw Error("No supported editable objects found. SVG import supports basic shapes, single absolute paths, text and embedded raster photos.");
 return {design:validateDesign(d),skipped};
}
