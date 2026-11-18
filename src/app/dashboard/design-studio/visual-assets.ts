import { layer, type Layer, type Design } from "./model";

export const visualStyles = ["Studio glow", "Editorial geometry", "Celebration", "Soft waves"] as const;
export type VisualStyle = typeof visualStyles[number];
const hex = (v: unknown): v is string => typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v);

/** Local procedural artwork. All objects are native editable layers; no external inference. */
export function visualLayers(width: number, height: number, colors: readonly string[], style: VisualStyle, variant = 0): Layer[] {
 if (!Number.isFinite(width) || !Number.isFinite(height) || width < 64 || height < 64 || width > 4096 || height > 4096) throw Error("Invalid canvas dimensions.");
 if (!visualStyles.includes(style)) throw Error("Choose a visual style.");
 const p = [...new Set(colors.filter(hex))].slice(0,20);
 const b = p[1] || "#101e3a", a = p[2] || "#315ee9", c = p[3] || "#56c9ef";
 const w=width,h=height,u=Math.min(w,h);
 const v = Math.max(0,Math.min(9999,Math.floor(Number.isFinite(variant)?variant:0)));
 const accent = v%2===0?a:c, secondary=v%2===0?c:a;
 const box=(name:string,x:number,y:number,ww:number,hh:number,props:Partial<Layer>={})=>layer("rect",{name,x,y,w:ww,h:hh,fill:b,...props});
 const circle=(name:string,x:number,y:number,ww:number,hh:number,props:Partial<Layer>={})=>layer("ellipse",{name,x,y,w:ww,h:hh,fill:accent,...props});
 const bg = box("Visual · base gradient",0,0,w,h,{gradient:"linear",gradientColor:secondary,gradientAngle:135+v%4*30,gradientOpacity:.32});
 if(style==="Studio glow") return [
  bg,circle("Visual · soft spotlight",w*.12,h*.02,w*.76,h*.70,{gradient:"radial",gradientColor:b,gradientOpacity:0,opacity:.75}),
  circle("Visual · pedestal shadow",w*.12,h*.80,w*.76,h*.12,{fill:b,blur:20,opacity:.45}),
  box("Visual · pedestal",w*.18,h*.72,w*.64,h*.17,{fill:b,radius:u*.025,gradient:"linear",gradientColor:accent,gradientAngle:90,gradientOpacity:.65}),
  circle("Visual · pedestal top",w*.18,h*.68,w*.64,h*.085,{fill:accent,gradient:"linear",gradientColor:secondary,gradientAngle:30,gradientOpacity:.8})
 ];
 if(style==="Editorial geometry") return [bg,
  box("Visual · diagonal panel",w*.65,-h*.14,w*.55,h*1.3,{fill:accent,rotation:-17-v%3*5,opacity:.85}),
  circle("Visual · orbit",w*.60,h*.08,u*.37,u*.37,{fill:secondary,opacity:.65}),
  box("Visual · accent rule",w*.08,h*.10,w*.20,Math.max(2,u*.009),{fill:secondary}),
  box("Visual · translucent panel",w*.08,h*.68,w*.48,h*.22,{fill:accent,radius:u*.02,opacity:.22})
 ];
 if(style==="Celebration"){
  const out=[bg,circle("Visual · highlight",w*.12,h*.06,w*.76,h*.68,{gradient:"radial",gradientColor:b,gradientOpacity:0,opacity:.70})];
  let seed=(v+27)*104729;
  const next=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
  for(let i=0;i<12;i++){
   const x=(i%2===0?.03+next()*.16:.79+next()*.16)*w;
   const y=(.06+next()*.85)*h;const s=u*(.012+next()*.025);
   out.push(layer(i%3===0?"star":"rect",{name:"Visual · confetti "+(i+1),x,y,w:s,h:i%3===0?s:s*.42,fill:i%2?accent:secondary,rotation:next()*180,opacity:.60+next()*.35,sides:5}));
  }
  return out;
 }
 return [bg,...[0,1,2].map(i=>circle("Visual · wave "+(i+1),-w*.22+i*w*.12,h*.65+i*h*.12,w*1.35,h*.55,{fill:i%2?secondary:accent,rotation:-8+i*4,opacity:.28+i*.12,gradient:"linear",gradientColor:b,gradientAngle:45,gradientOpacity:.35})),
  circle("Visual · upper glow",w*.63,-h*.20,w*.60,h*.60,{fill:secondary,gradient:"radial",gradientColor:b,gradientOpacity:0,opacity:.40})];
}

/** Insert behind artwork as one undoable operation, retaining existing layer object identity. */
export function insertVisual(d: Design, colors: readonly string[], style: VisualStyle, variant=0): Design {
 const parts=visualLayers(d.width,d.height,colors,style,variant);
 if(d.layers.length+parts.length>150)throw Error("This visual would exceed the 150-layer limit.");
 return {...d,layers:[...parts,...d.layers]};
}
