import { describe, expect, it } from "vitest";
import { assessInstagramImage, readImageDimensions } from "./image-dimensions";

function jpeg(width: number, height: number): Uint8Array {
  // SOI + APP0 + SOF0, no pixel decoder required for header dimensions.
  return Uint8Array.from([
    0xff,0xd8,0xff,0xe0,0,4,0,0,
    0xff,0xc0,0,11,8,
    (height>>8)&255,height&255,(width>>8)&255,width&255,
    1,1,0,2,0,
  ]);
}
function png(width: number, height: number): Uint8Array {
  return Uint8Array.from([137,80,78,71,13,10,26,10,0,0,0,13,73,72,68,82,
    (width>>>24)&255,(width>>>16)&255,(width>>>8)&255,width&255,
    (height>>>24)&255,(height>>>16)&255,(height>>>8)&255,height&255]);
}
function webpVp8x(width: number, height: number): Uint8Array {
  return Uint8Array.from([82,73,70,70,0,0,0,0,87,69,66,80,86,80,56,88,10,0,0,0,0,0,0,0,
    (width-1)&255,((width-1)>>8)&255,((width-1)>>16)&255,
    (height-1)&255,((height-1)>>8)&255,((height-1)>>16)&255]);
}
describe("bounded real image dimension inspection",()=>{
 it("parses JPEG SOF without trusting file extension",()=>{
  expect(readImageDimensions(jpeg(1080,1350),"jpeg")).toEqual({width:1080,height:1350});
  expect(readImageDimensions(jpeg(1080,1920),"jpeg")).toEqual({width:1080,height:1920});
 });
 it("reads PNG IHDR and WebP VP8X dimensions",()=>{
  expect(readImageDimensions(png(1080,1080),"png")).toEqual({width:1080,height:1080});
  expect(readImageDimensions(webpVp8x(1400,700),"webp")).toEqual({width:1400,height:700});
 });
 it("rejects invalid, tiny or truncated headers",()=>{
  expect(readImageDimensions(Uint8Array.from([0xff,0xd8,0xff]),"jpeg")).toBeNull();
  expect(readImageDimensions(png(0,0),"png")).toBeNull();
  expect(readImageDimensions(png(1200,800).slice(0,20),"png")).toBeNull();
 });
 it("allows square, landscape and 4:5 photos for Instagram feed",()=>{
  for(const d of [{width:1080,height:1080},{width:1080,height:1350},{width:1080,height:566}])
   expect(assessInstagramImage(d).valid).toBe(true);
 });
 it("blocks unsupported portrait and panoramas without cropping",()=>{
  const portrait=assessInstagramImage({width:1080,height:1920});
  expect(portrait).toMatchObject({valid:false,code:"INSTAGRAM_ASPECT_RATIO_UNSUPPORTED"});
  expect(portrait.message).toMatch(/will not silently crop/);
  expect(assessInstagramImage({width:2000,height:500}).valid).toBe(false);
  expect(assessInstagramImage({width:1,height:300}).valid).toBe(false);
 });
});
