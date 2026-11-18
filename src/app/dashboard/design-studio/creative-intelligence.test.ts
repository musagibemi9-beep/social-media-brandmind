import { describe, expect, it, vi } from "vitest";
import { normalizeCreativeRequest, proposeCreative, reviewCreativeIdea } from "./creative-intelligence";
import type { LayoutBrief } from "./layout-generator";
const idea: LayoutBrief = {headline:"Fresh ideas", supporting:"",cta:"Learn more",layout:"bold",background:"#12284c",accent:"#f39530",ink:"#ffffff"};
const request={brief:"Create a campaign poster",brand:"Test brand",palette:["#F39530"]};
describe("review-only creative intelligence",()=>{
 it("normalizes palettes and rejects empty briefs",()=>{
  expect(normalizeCreativeRequest({...request,palette:["#F39530","bad","#f39530"]}).palette).toEqual(["#f39530"]);
  expect(()=>normalizeCreativeRequest({...request,brief:" "})).toThrow();
 });
 it("reports contrast and brand accent problems",()=>{
  const result=reviewCreativeIdea({...idea,ink:"#12284c",accent:"#ff0000"},request.palette);
  expect(result.issues).toHaveLength(2);
  expect(result.score).toBe(45);
 });
 it("uses one draft when checks pass and always requires human review",async()=>{
  const provider=vi.fn(async()=>idea);
  const result=await proposeCreative(request,provider);
  expect(provider).toHaveBeenCalledTimes(1);
  expect(result.needsReview).toBe(true);
 });
 it("passes feedback and bounds revisions even when issues remain",async()=>{
  const provider=vi.fn(async()=>({...idea,ink:"#12284c"}));
  const result=await proposeCreative(request,provider);
  expect(provider).toHaveBeenCalledTimes(2);
  expect(provider).toHaveBeenLastCalledWith(expect.objectContaining({brand:"Test brand"}),expect.arrayContaining([expect.stringContaining("contrast")]));
  expect(result.review.issues.length).toBeGreaterThan(0);
  expect(result.needsReview).toBe(true);
 });
});
