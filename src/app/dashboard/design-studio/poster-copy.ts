import {blank,layer,validateDesign,type Design} from "./model";
import {EDITORIAL_FRAME} from "./photo-composition";
import {type LayoutBrief} from "./layout-generator";

type Copy={headline?:string;supporting?:string;cta?:string;brand?:string};
const fields:Record<string,keyof Copy>={"headline":"headline","supporting text":"supporting","supporting":"supporting","subheadline":"supporting","call to action":"cta","cta":"cta","brand":"brand"};
const limits:Record<keyof Copy,number>={headline:65,supporting:100,cta:26,brand:40};
function unquote(s:string){const t=s.trim();return ((t.startsWith('"')&&t.endsWith('"'))||(t.startsWith("“")&&t.endsWith("”")))?t.slice(1,-1):t;}
export function splitPosterBrief(brief:string){
 const copy:Copy={},visual:string[]=[];
 for(const line of brief.split(/\r?\n/)){
  const match=line.match(/^\s*(headline|supporting text|supporting|subheadline|call to action|cta|brand)\s*:\s*(.*?)\s*$/i);
  if(!match){visual.push(line);continue;}
  const key=fields[match[1].toLowerCase()],value=unquote(match[2]);
  if(value.length>limits[key])throw Error(key+" exceeds "+limits[key]+" characters. Shorten it explicitly before continuing.");
  if(copy[key]!==undefined)throw Error("Specify "+key+" only once.");
  copy[key]=value;
 }
 return {copy,visual:visual.join("\n").trim()};
}
export function preserveExplicitCopy(idea:LayoutBrief,brief:string):LayoutBrief{
 const {copy}=splitPosterBrief(brief);return {...idea,headline:copy.headline||idea.headline,supporting:copy.supporting??idea.supporting,cta:copy.cta??idea.cta};
}
export function visualOnlyBrief(brief:string){
 const {visual}=splitPosterBrief(brief);
 return "Create only the central artwork for a poster. Ignore any poster layout or written-copy instructions in the following visual direction. No letters, words, numbers, typography, text, logos or CTA. "+(visual||"Create a clean abstract visual suitable for the brand.");
}
/** Exact user-provided copy is rendered by the editor, not by an image model. */
export function buildExactPoster(brief:string,w:number,h:number):Design{
 const {copy}=splitPosterBrief(brief);if(!copy.headline)throw Error("Add a line beginning Headline: to specify exact poster text.");
 const d=blank(w,h),u=Math.min(w,h),dark="#15171b",blue="#0f52ba";
 d.name=copy.headline;d.background="#ffffff";
 const text=(name:string,value:string,y:number,hh:number,fs:number,bold=false,color=dark)=>layer("text",{name,text:value,x:w*.08,y:h*y,w:w*.84,h:h*hh,font:"Arial",fontSize:u*fs,bold,fill:color,align:"middle",lineHeight:1.1});
 if(copy.brand)d.layers.push(text("Brand",copy.brand,.055,.05,.027,true,blue));
 d.layers.push(text("Headline",copy.headline,.13,.18,.058,true));
 d.layers.push(layer("rect",{name:EDITORIAL_FRAME,x:w*.13,y:h*.33,w:w*.74,h:h*.40,fill:"#f5f7fb",radius:u*.012}));
 if(copy.supporting)d.layers.push(text("Supporting text",copy.supporting,.755,.075,.030));
 if(copy.cta){d.layers.push(layer("rect",{name:"CTA background",x:w*.30,y:h*.86,w:w*.40,h:h*.075,fill:blue,radius:u*.02}),text("Call to action",copy.cta,.875,.05,.031,true,"#ffffff"));}
 return validateDesign(d);
}
