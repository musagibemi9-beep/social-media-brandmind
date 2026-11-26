import {describe,it,expect} from "vitest";
import {profilePreferences,profileRole,prioritizeTools,focusedNavigation,focusLabels,profileGoals,goalRecommendations} from "./experience-profile";
describe("experience personalization is non-authorizing",()=>{
 it("accepts only known roles",()=>{expect(profileRole("agency")).toBe("agency");expect(profileRole("admin")).toBeNull();expect(profileRole({})).toBeNull()});
 it("normalizes and deduplicates submitted preferences",()=>{const f=new FormData();f.append("role","creator");f.append("tools","ai");f.append("tools","ai");f.append("tools","admin");f.append("count","50+");f.append("channels","Instagram");f.append("channels","invalid");expect(profilePreferences(f)).toEqual({arstar_profile_role:"creator",arstar_profile_tools:["ai"],arstar_profile_count:"50+",arstar_profile_channels:["Instagram"]})});
 it("allows an empty optional profile",()=>{expect(profilePreferences(new FormData())).toEqual({arstar_profile_role:null,arstar_profile_tools:[],arstar_profile_count:null,arstar_profile_channels:[]})});
 it("reorders without losing or mutating tools",()=>{const items=[{label:"CRM"},{label:"Design Studio"},{label:"Library"},{label:"Plan Studio"}];const result=prioritizeTools(items,"creator");expect(result.map(x=>x.label)).toEqual(["Design Studio","Plan Studio","Library","CRM"]);expect(items[0].label).toBe("CRM");expect(new Set(result)).toEqual(new Set(items));expect(prioritizeTools(items,"admin")).toEqual(items)});
});

describe("adaptive experience goals",()=>{
 const catalog=["Home","Create","Publish","Inbox","Insights","All tools","Design Studio","CRM","Brands","Plan Studio","AI Agents","Integrations","Developer settings","Usage & extensions","Brand Intelligence"].map(label=>({label}));
 it("ignores unknown and duplicate goals",()=>{expect(profileGoals(["sales","sales","admin"])).toEqual(["sales"]);expect(profileGoals("sales")).toEqual([])});
 it("gives creators and developers different focused menus",()=>{expect(focusedNavigation(catalog,"creator",[]).map(x=>x.label)).toContain("Design Studio");expect(focusedNavigation(catalog,"developer",[]).map(x=>x.label)).not.toContain("Design Studio");expect(focusedNavigation(catalog,"developer",[]).map(x=>x.label)).toContain("Developer settings")});
 it("uses explicit objectives before role defaults and preserves discovery",()=>{expect(focusLabels("creator",["sales"])[0]).toBe("CRM");const result=focusedNavigation(catalog,"creator",["sales"]);expect(result[0].label).toBe("Home");expect(result[result.length-1].label).toBe("All tools");expect(result.length).toBeLessThanOrEqual(7);expect(catalog.some(x=>x.label==="Developer settings")).toBe(true)});
 it("offers only recognized goal recommendations",()=>{expect(goalRecommendations(["creative","unknown"]).map(g=>g.href)).toEqual(["/dashboard/create"])});
});
