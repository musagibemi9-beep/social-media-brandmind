import {describe,it,expect} from "vitest";
import {recommendExtensions} from "./extension-recommendations";
describe("optional value recommendations",()=>{
 it("matches different customer needs",()=>{expect(recommendExtensions({role:"creator",goals:[]})[0]?.key).toBe("aiActions");expect(recommendExtensions({role:"owner",goals:[]})[0]?.key).toBe("crm");expect(recommendExtensions({role:"agency",goals:[]})[0]?.key).toBe("brands");});
 it("prioritizes explicit goals and excludes active grants",()=>{const result=recommendExtensions({role:"creator",goals:["sales"],activeKeys:["crm","customerMessaging"]});expect(result[0]?.key).toBe("conversionAnalytics");expect(result.some(r=>r.key==="crm")).toBe(false)});
 it("does not sell access to social performance",()=>{for(const role of ["creator","owner","agency","nonprofit","team","developer"])expect(recommendExtensions({role,goals:["audience","engagement"]}).some(r=>r.key==="advancedAnalytics" as string)).toBe(false)});
 it("does not guess interests from invalid or missing preferences",()=>{expect(recommendExtensions({role:"admin",goals:["unknown"]})).toEqual([])});
 it("returns unique bounded recommendations",()=>{const r=recommendExtensions({role:"creator",goals:["creative","creative","sales"]});expect(r.length).toBeLessThanOrEqual(4);expect(new Set(r.map(x=>x.key)).size).toBe(r.length)});
 it("incorporates workflow context without guessing from invalid preferences",()=>{expect(recommendExtensions({role:"other",goals:[],workflow:"small-team"}).some(r=>r.key==="teamWorkflows"||r.key==="teamMembers")).toBe(true);expect(recommendExtensions({role:"other",goals:[],workflow:"automated"}).some(r=>r.key==="recurringWorkflows"||r.key==="campaigns")).toBe(true);expect(recommendExtensions({role:"admin",goals:["unknown"],workflow:"unknown"})).toEqual([])});
});
