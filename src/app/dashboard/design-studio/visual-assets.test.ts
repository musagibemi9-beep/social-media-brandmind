import {describe,it,expect} from "vitest";
import {blank,layer,validateDesign} from "./model";
import {visualLayers,insertVisual,visualStyles} from "./visual-assets";
describe("local editable visual assets",()=>{
 it("generates validated native editable layers at every supported aspect ratio",()=>{
  for(const [w,h] of [[1080,1080],[1080,1920],[1640,624],[64,64]])for(const style of visualStyles){
   const d=insertVisual(blank(w,h),["#ffffff","#1b3764","#f39530"],style,3);
   const checked=validateDesign(d);
   expect(checked.layers.length).toBe(d.layers.length);
   expect(d.layers.every(l=>l.kind!=="image"&&!l.locked&&!l.src)).toBe(true);
   expect(d.layers[0]).toMatchObject({x:0,y:0,w,h});
  }
 });
 it("keeps the existing artwork on top and unmodified",()=>{
  const d=blank();const title=layer("text",{text:"Launch"});d.layers=[title];
  const next=insertVisual(d,[],"Studio glow");
  expect(next.layers.at(-1)).toBe(title);expect(d.layers).toEqual([title]);expect(next.id).toBe(d.id);
 });
 it("rejects over-capacity compositions and invalid input",()=>{
  const d=blank();d.layers=Array.from({length:149},()=>layer("rect"));
  expect(()=>insertVisual(d,[],"Celebration")).toThrow("150-layer");
  expect(()=>visualLayers(NaN,1080,[],"Studio glow")).toThrow();
 });
 it("reproduces an arrangement without depending on model calls",()=>{
  const compare=(v:number)=>visualLayers(1080,1080,[],"Celebration",v).map(({id,...rest})=>{void id;return rest});
  expect(compare(5)).toEqual(compare(5));expect(compare(5)).not.toEqual(compare(6));
 });
});
