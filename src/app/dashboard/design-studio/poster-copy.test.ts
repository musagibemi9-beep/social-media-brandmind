import {describe,it,expect} from "vitest";
import {buildExactPoster,splitPosterBrief,preserveExplicitCopy,visualOnlyBrief} from "./poster-copy";
import {readBrief} from "./layout-generator";
import {EDITORIAL_FRAME} from "./photo-composition";

const brief='Brand: ARSTARCOM\nHeadline: "Your entire digital world. Connected."\nSupporting text: "Create. Manage. Grow."\nCTA: "Start Free"\nVisual: A central 3D globe';
describe("exact poster copy",()=>{
 it("preserves explicit copy as separate editable layers",()=>{
  const d=buildExactPoster(brief,1080,1080);
  expect(d.layers.filter(l=>l.kind==="text").map(l=>l.text)).toEqual(["ARSTARCOM","Your entire digital world. Connected.","Create. Manage. Grow.","Start Free"]);
  expect(d.layers.filter(l=>l.name===EDITORIAL_FRAME)).toHaveLength(1);
 });
 it("removes labeled copy from image prompt",()=>{
  const p=visualOnlyBrief(brief);
  expect(p).toContain("A central 3D globe");
  expect(p).not.toContain("Start Free");
  expect(p).not.toContain("Your entire digital world");
 });
 it("preserves requested words despite a model substitution",()=>{
  const result=preserveExplicitCopy(readBrief({headline:"Incorrect headline",supporting:"Wrong",cta:"Buy"}),brief);
  expect(result.headline).toBe("Your entire digital world. Connected.");
  expect(result.cta).toBe("Start Free");
 });
 it("rejects repeated fields and overlength rather than silently cutting words",()=>{
  expect(()=>splitPosterBrief("Headline: One\nHeadline: Two")).toThrow();
  expect(()=>splitPosterBrief("Headline: "+"x".repeat(66))).toThrow();
 });
 it("requires explicit headline for exact layout",()=>{
  expect(()=>buildExactPoster("Visual: Globe",1080,1080)).toThrow();
 });
});
