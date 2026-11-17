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

import {selectedGroupIds,setLayerGroup} from "./model";
import {readBrief,composeDesign} from "./layout-generator";
import {simplePath} from "./svg-import";
describe("Design Studio v3: paths, groups, briefs and safe SVG",()=>{
 it("uses cubic control handles for vector paths",()=>{expect(penPath([[0,0],[1,1]],100,100,false,false,[[0,0,.2,0],[-.2,0,0,0]])).toBe("M0 0 C20 0 80 100 100 100")});
 it("retains editable cubic handles through project validation",()=>{const d=blank();d.layers=[layer("pen",{bezier:true,handles:[[0,0,.2,0],[-.2,0,0,0]],points:[[0,0],[1,1]]})];expect(validateDesign(d).layers[0]).toMatchObject({bezier:true,handles:[[0,0,.2,0],[-.2,0,0,0]]})});
 it("groups unlocked layers without moving locked or hidden members",()=>{const a=layer("rect"),b=layer("ellipse"),c=layer("text",{locked:true,groupId:"g"}),e=layer("rect",{hidden:true,groupId:"g"});const set=setLayerGroup([a,b,c,e],[a.id,b.id],"g");expect(selectedGroupIds(set,a.id)).toEqual([a.id,b.id]);expect(set[2].locked).toBe(true);expect(a.groupId).toBe("")});
 it("builds an editable validated design rather than a flattened image",()=>{const d=composeDesign({headline:"Launch day",supporting:"Discover the collection",cta:"Explore",layout:"bold",background:"#112244",ink:"#ffffff",accent:"#4477ff"},1080,1350);expect(d.height).toBe(1350);expect(d.layers.filter(l=>l.kind==="text").map(l=>l.text)).toContain("Launch day");expect(d.layers.some(l=>l.kind==="rect")).toBe(true);expect(d.layers.every(l=>l.kind!=="image")).toBe(true)});
 it("validates generated briefs and limits untrusted color values",()=>{expect(()=>readBrief({headline:""})).toThrow();expect(readBrief({headline:"Test",accent:"url(https://example.com/a)",layout:"html"})).toMatchObject({accent:"#497ce8",layout:"minimal"})});
 it("parses simple SVG lines and cubic paths into editable point data",()=>{expect(simplePath("M0 0 H100 V100 Z")).toMatchObject({points:[[0,0],[100,0],[100,100]],closed:true});expect(simplePath("M 0 0 C 20 0 80 100 100 100")).toMatchObject({handles:[[0,0,20,0],[-20,0,0,0]]})});
 it("rejects unsupported, malformed and multi-subpath SVG path syntax",()=>{for(const s of ["M0 0 A10 10 0 0 1 20 20","M0 0 L","M0 0 L10 10 M20 20 L30 30","M0 0 l1 1","M0 0<script>"])expect(()=>simplePath(s)).toThrow()});
});

import {makeProject,validateProject,clonePage,replacePage,fontAsset,fontCSS} from "./project";
import {pdfPages} from "./pdf-import";
describe("Design Studio multi-page projects",()=>{
 it("upgrades a legacy single page without losing the original artwork",()=>{const d=blank();d.layers=[layer("text",{text:"Legacy artwork"})];const p=validateProject(d);expect(p.version).toBe(2);expect(p.pages[0].id).toBe(d.id);expect(p.pages[0].layers[0].text).toBe("Legacy artwork")});
 it("duplicates pages and remaps layer and group IDs",()=>{const d=blank();d.layers=[layer("rect",{groupId:"shared"}),layer("text",{groupId:"shared"})];const copy=clonePage(d);expect(copy.id).not.toBe(d.id);expect(copy.layers[0].id).not.toBe(d.layers[0].id);expect(copy.layers[0].groupId).toBe(copy.layers[1].groupId);expect(copy.layers[0].groupId).not.toBe("shared")});
 it("keeps untouched pages when updating the selected page",()=>{const p=makeProject();const b=blank();const changed={...p.pages[0],name:"Edited"};expect(replacePage([p.pages[0],b],0,changed)).toEqual([changed,b])});
 it("rejects excessive pages and unsafe font data",()=>{const p=makeProject();expect(()=>validateProject({...p,pages:Array.from({length:13},()=>blank())})).toThrow();expect(()=>fontAsset({family:"BMFont-0123456789ab",label:"Bad",data:"https://example.com/f.woff"})).toThrow()});
 it("retains an approved custom font in the project and creates safe CSS",()=>{const p=makeProject();const f=fontAsset({family:"BMFont-0123456789ab",label:"Example",data:"data:font/woff;base64,d09GRgAAAAA="});p.fonts=[f];p.pages[0].layers=[layer("text",{font:f.family})];const valid=validateProject(p);expect(valid.pages[0].layers[0].font).toBe(f.family);expect(fontCSS(valid.fonts)).toContain("@font-face")});
 it("converts PDF text into editable layers and validates page sizes",()=>{const p=pdfPages([{width:400,height:600,items:[{text:"Editable PDF words",x:40,y:50,w:180,h:30,fontSize:18}]}],"text");expect(p[0].layers[0]).toMatchObject({kind:"text",text:"Editable PDF words",fontSize:18});expect(()=>pdfPages([{width:0,height:600}],"text")).toThrow()});
});

import {durationOf,layerWindow,layerPose,smartResize,toneValues,sepiaValues} from "./motion";
import {studioTemplate,templateCatalog} from "./templates";
import {videoDimensions} from "./video-export";
describe("Motion, photo controls and smart resize",()=>{
 it("normalizes old projects and preserves motion parameters on import",()=>{const d=blank();d.duration=8;d.layers=[layer("text",{motionIn:"rise",motionOut:"fade",motionStart:1,motionEnd:6,motionSpeed:1,exposure:.5,sharpness:25})];const safe=validateDesign(d);expect(safe.duration).toBe(8);expect(safe.layers[0]).toMatchObject({motionIn:"rise",motionStart:1,motionEnd:6,exposure:.5,sharpness:25});const legacy=validateDesign({...d,duration:undefined,layers:[{...d.layers[0],motionIn:undefined,exposure:undefined}]});expect(durationOf(legacy)).toBe(6);expect(legacy.layers[0]).toMatchObject({motionIn:"none",exposure:0})});
 it("computes bounded in and out animation states",()=>{const d=blank();d.duration=8;const l=layer("rect",{motionStart:1,motionEnd:6,motionIn:"rise",motionOut:"fade",motionSpeed:1});expect(layerWindow(l,8)).toEqual({start:1,end:6});expect(layerPose(l,0,d).alpha).toBe(0);expect(layerPose(l,1,d).y).toBeCloseTo(140.4);expect(layerPose(l,3,d)).toMatchObject({alpha:1,x:0,y:0,scale:1});expect(layerPose(l,6,d).alpha).toBe(0)});
 it("fits artwork without distorting proportions and supports fill",()=>{const d=blank(1000,1000);d.layers=[layer("ellipse",{x:0,y:0,w:100,h:100})];const fit=smartResize(d,2000,1000,"fit");expect(fit.layers[0]).toMatchObject({x:500,w:100,h:100});const fill=smartResize(d,2000,1000,"fill");expect(fill.layers[0]).toMatchObject({x:0,y:-500,w:200,h:200});expect(d.width).toBe(1000)});
 it("supplies valid photo tone and color matrices",()=>{const values=toneValues(25,-20).split(" ").map(Number);expect(values).toHaveLength(9);expect(values.every(v=>v>=0&&v<=1)).toBe(true);expect(sepiaValues(0).split(" ").map(Number)).toEqual([1,0,0,0,0,0,1,0,0,0,0,0,1,0,0,0,0,0,1,0])});
 it("has an original expanded editable template library",()=>{expect(templateCatalog).toHaveLength(17);const p=studioTemplate("Animated announcement",1080,1920);expect(p.layers.some(l=>l.motionIn==="rise")).toBe(true);expect(validateDesign(p).layers.some(l=>l.kind==="text")).toBe(true)});
 it("bounds video dimensions to even codec-compatible sizes",()=>{expect(videoDimensions(1080,1920)).toEqual({width:404,height:720});expect(videoDimensions(1000,1000)).toEqual({width:720,height:720})});
});
