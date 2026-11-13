import {describe,it,expect} from "vitest";
import {BRANDMIND_PLANS,connectionSlots,DEFAULT_FREE_ACCOUNT_LIMIT,visiblePlan} from "./plans";
describe("SaaS account slots and proposed pricing",()=>{
 it("defaults new workspaces to free 3",()=>expect(connectionSlots({used:1})).toEqual({used:1,limit:3,remaining:2,limitReached:false}));
 it("rejects new connections after workspace slots fill",()=>expect(connectionSlots({planKey:"free",used:3}).limitReached).toBe(true));
 it("preserves legacy workspaces and configurable existing capacity",()=>{
   expect(connectionSlots({planKey:"legacy",accountLimit:8,used:5})).toEqual({used:5,limit:8,remaining:3,limitReached:false});
 });
 it("defines only proposed prices and supported plan keys",()=>{
  expect(BRANDMIND_PLANS.map(p=>p.accountLimit)).toEqual([3,8,25]);
  expect(BRANDMIND_PLANS.every(p=>p.monthlyUGX!==null)).toBe(true);
  expect(visiblePlan("enterprise")).toBeNull();
  expect(DEFAULT_FREE_ACCOUNT_LIMIT).toBe(3);
 });
});
