import {blank,layer,validateDesign,fonts,type Design} from "./model";
export type LayoutBrief={headline:string;supporting:string;cta:string;layout:"editorial"|"bold"|"minimal";background:string;accent:string;ink:string};
const hex=(v:unknown,fallback:string)=>typeof v==="string"&&/^#[0-9a-f]{6}$/i.test(v)?v:fallback;
const trim=(v:unknown,n:number)=>typeof v==="string"?v.trim().slice(0,n):"";
export function readBrief(raw:unknown):LayoutBrief{
 if(!raw||typeof raw!=="object")throw Error("Expected a structured design brief.");
 const b=raw as Partial<LayoutBrief>;const headline=trim(b.headline,65);if(!headline)throw Error("The design brief needs a headline.");
 return {headline,supporting:trim(b.supporting,100),cta:trim(b.cta,26),layout:b.layout==="editorial"||b.layout==="bold"?b.layout:"minimal",background:hex(b.background,"#12284c"),accent:hex(b.accent,"#497ce8"),ink:hex(b.ink,"#ffffff")};
}
function luminance(hex:string){const p=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);return .2126*p[0]+.7152*p[1]+.0722*p[2]}
function contraste(a:string,b:string){const x=luminance(a),y=luminance(b);return(Math.max(x,y)+.05)/(Math.min(x,y)+.05)}
function readable(ink:string,bg:string){return contraste(ink,bg)>=4.5?ink:contraste("#ffffff",bg)>=contraste("#142642",bg)?"#ffffff":"#142642"}
export function composeDesign(raw:unknown,w:number,h:number,font="Arial"):Design{
 const b=readBrief(raw),d=blank(w,h),u=Math.min(w,h),ink=readable(b.ink,b.background),f=fonts.includes(font)?font:"Arial";
 d.name=b.headline;d.background=b.background;
 const txt=(text:string,x:number,y:number,width:number,hgt:number,size:number,bold=false,color=ink)=>layer("text",{name:bold?"Headline":"Copy",text,x,y,w:width,h:hgt,fontSize:size,font:f,bold,fill:color,lineHeight:1.12});
 const box=(x:number,y:number,width:number,height:number,fill:string)=>layer("rect",{x,y,w:width,h:height,fill});
 const left=w*.08,right=w*.84;
 if(b.layout==="editorial"){
 d.layers.push(box(left,h*.08,right,h*.33,b.accent),layer("rect",{name:"Photo placeholder — replace with image",x:w*.12,y:h*.12,w:w*.76,h:h*.25,fill:b.background,radius:u*.018}),{...txt("ADD AN IMAGE",w*.17,h*.20,w*.66,h*.08,.032*u,true,ink),name:"Editorial image hint"},txt(b.headline,left,h*.47,right,h*.2,.062*u,true));
 }else if(b.layout==="bold"){
 d.layers.push(layer("ellipse",{x:w*.67,y:-h*.05,w:w*.42,h:h*.35,fill:b.accent,opacity:.72}),box(left,h*.13,w*.15,h*.012,b.accent),txt(b.headline,left,h*.28,right,h*.32,.081*u,true));
 }else{
 d.layers.push(box(left,h*.12,w*.20,h*.009,b.accent),txt(b.headline,left,h*.27,right,h*.34,.079*u,true));
 }
 if(b.supporting)d.layers.push(txt(b.supporting,left,h*.69,right,h*.14,.032*u,false));
 if(b.cta){const y=h*.88,bw=Math.min(w*.84,Math.max(w*.30,b.cta.length*.019*u+u*.08));d.layers.push(layer("rect",{name:"CTA background",x:left,y,w:bw,h:h*.082,fill:b.accent,radius:u*.012}),txt(b.cta,left+u*.025,y+h*.013,bw-u*.05,h*.06,.029*u,true,readable(b.ink,b.accent)))}
 return validateDesign(d);
}
