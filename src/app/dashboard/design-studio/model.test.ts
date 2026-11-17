import {describe,it,expect} from "vitest";
import {blank,layer,resizeDesign,reorder,validateDesign,template,alignLayer} from "./model";
describe("Design Studio model",()=>{
 it("resizes geometry and font proportionally",()=>{const d=blank();d.layers=[layer("text",{x:100,w:200,fontSize:50})];const next=resizeDesign(d,540,540);expect(next.layers[0]).toMatchObject({x:50,w:100,fontSize:25});expect(d.width).toBe(1080)});
 it("reorders and aligns without mutating the source",()=>{const d=blank();const a=layer("rect"),b=layer("text");d.layers=[a,b];expect(reorder(d.layers,a.id,1)).toEqual([b,a]);expect(d.layers[0]).toBe(a);expect(alignLayer(a,d,"right").x).toBe(1080-a.w)});
 it("rejects imported external and executable image references",()=>{const d=blank();d.layers=[layer("image",{src:"https://example.com/file.svg"})];expect(()=>validateDesign(d)).toThrow();d.layers[0].src="data:image/svg+xml;base64,AAAA";expect(()=>validateDesign(d)).toThrow()});
 it("normalizes unsafe values and ignores unknown attributes",()=>{const d=blank();d.layers=[layer("rect",{opacity:10,fill:"url(https://example.com/a)",w:-1})];const valid=validateDesign(d);expect(valid.layers[0]).toMatchObject({opacity:1,w:1,fill:"#315ee9"})});
 it("generates original editable templates",()=>{const d=template("Quote card",1080,1350);expect(d.height).toBe(1350);expect(d.layers.some(l=>l.kind==="text")).toBe(true);expect(validateDesign(d).layers.length).toBe(d.layers.length)});
});
