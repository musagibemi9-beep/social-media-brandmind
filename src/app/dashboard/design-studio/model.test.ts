import {describe,it,expect} from "vitest";
import {removeSolidBackdrop} from "./pixel-tools";
import {blank,layer,resizeDesign,reorder,validateDesign,template,alignLayer,shapePath,penPath,shapeKinds} from "./model";
describe("Design Studio model",()=>{
 it("resizes geometry and font proportionally",()=>{const d=blank();d.layers=[layer("text",{x:100,w:200,fontSize:50})];const next=resizeDesign(d,540,540);expect(next.layers[0]).toMatchObject({x:50,w:100,fontSize:25});expect(d.width).toBe(1080)});
 it("reorders and aligns without mutating the source",()=>{const d=blank();const a=layer("rect"),b=layer("text");d.layers=[a,b];expect(reorder(d.layers,a.id,1)).toEqual([b,a]);expect(d.layers[0]).toBe(a);expect(alignLayer(a,d,"right").x).toBe(1080-a.w)});
 it("rejects imported external and executable image references",()=>{const d=blank();d.layers=[layer("image",{src:"https://example.com/file.svg"})];expect(()=>validateDesign(d)).toThrow();d.layers[0].src="data:image/svg+xml;base64,AAAA";expect(()=>validateDesign(d)).toThrow()});
 it("normalizes unsafe values and ignores unknown attributes",()=>{const d=blank();d.layers=[layer("rect",{opacity:10,fill:"url(https://example.com/a)",w:-1})];const valid=validateDesign(d);expect(valid.layers[0]).toMatchObject({opacity:1,w:1,fill:"#315ee9"})});
 it("generates original editable templates",()=>{const d=template("Quote card",1080,1350);expect(d.height).toBe(1350);expect(d.layers.some(l=>l.kind==="text")).toBe(true);expect(validateDesign(d).layers.length).toBe(d.layers.length)});
});

describe("Design Studio v2",()=>{
 it("creates a closed scalable path for every frame shape",()=>{for(const kind of shapeKinds){const d=shapePath(kind,320,180,7,.4,20);expect(d.startsWith("M")).toBe(true);expect(d.endsWith("Z")).toBe(true);expect(d).not.toMatch(/NaN|Infinity/) }});
 it("supports editable point paths and smoothed curves",()=>{const p=[[0,0],[.5,1],[1,0]];expect(penPath(p,100,100,true,false)).toBe("M0 0 L50 100 L100 0 Z");expect(penPath(p,100,100,false,true)).toContain("Q50 100");});
 it("loads legacy projects with safe defaults",()=>{const d=blank();const old=JSON.parse(JSON.stringify(layer("rect")));for(const k of ["gradient","frame","fade","lineHeight","letterSpacing","imageZoom","smooth"])delete old[k];d.layers=[old];expect(validateDesign(d).layers[0]).toMatchObject({gradient:"solid",frame:"rect",fade:"none",lineHeight:1.15,imageZoom:1});});
 it("preserves gradients, editable frame geometry and fade through import",()=>{const d=blank();d.layers=[layer("star",{sides:8,gradient:"radial",gradientColor:"#edcba1",gradientOpacity:.4,fade:"vertical",innerRadius:.33})];expect(validateDesign(d).layers[0]).toMatchObject({sides:8,gradient:"radial",fade:"vertical",innerRadius:.33,gradientOpacity:.4});});
 it("validates image frame controls and clamps invalid options",()=>{const d=blank();d.layers=[layer("image",{src:"data:image/png;base64,AAAA",frame:"heart",imageZoom:100,warmth:900,imageX:-999})];expect(validateDesign(d).layers[0]).toMatchObject({frame:"heart",imageZoom:4,warmth:100,imageX:-100});});
});

describe("Solid backdrop tool",()=>{
 it("removes connected uniform background without erasing isolated matching pixels",()=>{const w=5,h=5;const arr=new Uint8ClampedArray(w*h*4);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const border=x===0||y===0||x===w-1||y===h-1,center=x===2&&y===2;const v=border||center?255:12;arr.set([v,v,v,255],(y*w+x)*4)}expect(removeSolidBackdrop(arr,w,h,20)).toBe(16);expect(arr[(2*w+2)*4+3]).toBe(255);expect(arr[3]).toBe(0);});
 it("rejects mismatched dimensions",()=>{expect(()=>removeSolidBackdrop(new Uint8ClampedArray(4),2,2,20)).toThrow()});
});
