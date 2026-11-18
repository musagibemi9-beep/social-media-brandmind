import {describe,it,expect} from "vitest";
import {blank,layer,validateDesign} from "./model";
import {composeDesign} from "./layout-generator";
import {buildPhotoBrief,findEditorialFrame,placeEditorialPhoto,readFluxPhoto} from "./photo-composition";
describe("local editorial photo composition",()=>{
 it("uses an original crop-safe visual brief and a bounded palette",()=>{
  const p=buildPhotoBrief("A product on a table","Brand",["#112244","invalid"],1080,1350);
  expect(p).toContain("portrait");expect(p).toContain("#112244");expect(p).not.toContain("invalid");expect(p).toContain("No typography");
  expect(()=>buildPhotoBrief(" ","Brand",[],1080,1080)).toThrow();
 });
 it("fills the generated frame while retaining editable typography and other shapes",()=>{
  const d=composeDesign({headline:"Hello",supporting:"Our story",cta:"Learn more",layout:"editorial",background:"#112244",accent:"#4477ff",ink:"#ffffff"},1080,1350);
  const target=findEditorialFrame(d)!;const heading=d.layers.find(l=>l.text==="Hello");
  const next=placeEditorialPhoto(d,target.id,"data:image/png;base64,AAAA");
  expect(next.layers.find(l=>l.id===target.id)).toMatchObject({kind:"image",x:target.x,y:target.y,w:target.w,h:target.h,fit:"slice"});
  expect(next.layers).toContain(heading);expect(next.layers.some(l=>l.text==="ADD AN IMAGE")).toBe(false);expect(d.layers.find(l=>l.id===target.id)?.kind).toBe("rect");
  expect(validateDesign(next).layers.length).toBe(next.layers.length);
 });
 it("rejects remote images, missing frames and locked frames",()=>{
  const d=blank();const p=layer("rect",{name:"Photo placeholder — replace with image",locked:true});d.layers=[p];
  expect(findEditorialFrame(d)).toBeUndefined();expect(()=>placeEditorialPhoto(d,p.id,"data:image/png;base64,AAAA")).toThrow();
  expect(()=>placeEditorialPhoto(d,p.id,"https://example.com/a.jpg")).toThrow();
 });
 it("recognizes a bounded FLUX JPEG response without calling any service",()=>{
  expect(readFluxPhoto({success:true,result:{image:"/9j/AAAA"}})).toBe("data:image/jpeg;base64,/9j/AAAA");
  expect(()=>readFluxPhoto({success:false,result:{image:"/9j/AAAA"}})).toThrow();
  expect(()=>readFluxPhoto({success:true,result:{image:"https://example.com"}})).toThrow();
 });
});
