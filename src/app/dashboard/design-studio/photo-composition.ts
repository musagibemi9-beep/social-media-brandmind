import { type Design, type Layer } from "./model";
export const EDITORIAL_FRAME = "Photo placeholder — replace with image";
export const EDITORIAL_HINT = "Editorial image hint";
const hex = (value: string) => /^#[0-9a-f]{6}$/i.test(value);
const photoData = /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;

/** Prepare a provider-neutral brief without sending anything to an external service. */
export function buildPhotoBrief(brief: string, brand: string, colors: readonly string[], width: number, height: number): string {
 const text=brief.trim().slice(0,1200);
 if(!text)throw Error("Enter a visual brief.");
 const ratio=width>height*1.1?"landscape":height>width*1.1?"portrait":"square";
 const palette=[...new Set(colors.filter(hex))].slice(0,8).join(", ");
 return [
  "Create an original photographic asset, not a finished poster.",
  text,
  brand.trim()?"Brand reference: "+brand.trim().slice(0,100)+".":"",
  palette?"Suggested visual palette: "+palette+".":"",
  "Composition: "+ratio+" artboard; keep the main subject within the central crop-safe area, with room for design overlays.",
  "No typography, logos, watermarks or fabricated product packaging. Do not render promotional claims in the image.",
  "Use natural lighting and convincing visual details appropriate to the brief."
 ].filter(Boolean).join("\n").slice(0,2048);
}

export function findEditorialFrame(d: Design): Layer|undefined {
 return d.layers.find(l=>l.name===EDITORIAL_FRAME&&!l.locked&&!l.hidden&&(l.kind==="rect"||l.kind==="image"));
}

/** Replace only the designated editorial photo frame. Keep independent editable copy, other art and original geometry. */
export function placeEditorialPhoto(d:Design,id:string,src:string):Design {
 if(src.length>8_000_000||!photoData.test(src))throw Error("Invalid embedded photograph.");
 const target=d.layers.find(l=>l.id===id&&l.name===EDITORIAL_FRAME&&!l.locked&&!l.hidden&&(l.kind==="rect"||l.kind==="image"));
 if(!target)throw Error("The editorial photo frame is no longer available.");
 const hintIndex=d.layers.findIndex((l,i)=>i>d.layers.indexOf(target)&&l.kind==="text"&&!l.locked&&(l.name===EDITORIAL_HINT||l.text==="ADD AN IMAGE")&&l.x>=target.x&&l.y>=target.y&&l.x+l.w<=target.x+target.w+.01&&l.y+l.h<=target.y+target.h+.01);
 return {...d,layers:d.layers.filter((_,i)=>i!==hintIndex).map(l=>l.id===id?{...l,kind:"image" as const,src,frame:"rect" as const,fit:"slice" as const,imageZoom:1,imageX:0,imageY:0}:l)};
}

/** Decode only bounded JPEG results from the documented FLUX response envelope. No network or credentials. */
export function readFluxPhoto(value:unknown):string{
 if(!value||typeof value!=="object")throw Error("Invalid image provider result.");
 const envelope=value as {success?:unknown;result?:{image?:unknown}};
 const image=envelope.result?.image;
 if(envelope.success!==true||typeof image!=="string"||image.length>7_500_000||!/^\/9j\/[A-Za-z0-9+/=]+$/.test(image))throw Error("The provider did not return a supported JPEG image.");
 return "data:image/jpeg;base64,"+image;
}
