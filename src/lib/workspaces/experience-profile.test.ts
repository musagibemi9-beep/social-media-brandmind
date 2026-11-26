import {describe,it,expect} from "vitest";
import {profilePreferences,profileRole,prioritizeTools} from "./experience-profile";
describe("experience personalization is non-authorizing",()=>{
 it("accepts only known roles",()=>{expect(profileRole("agency")).toBe("agency");expect(profileRole("admin")).toBeNull();expect(profileRole({})).toBeNull()});
 it("normalizes and deduplicates submitted preferences",()=>{const f=new FormData();f.append("role","creator");f.append("tools","ai");f.append("tools","ai");f.append("tools","admin");f.append("count","50+");f.append("channels","Instagram");f.append("channels","invalid");expect(profilePreferences(f)).toEqual({arstar_profile_role:"creator",arstar_profile_tools:["ai"],arstar_profile_count:"50+",arstar_profile_channels:["Instagram"]})});
 it("allows an empty optional profile",()=>{expect(profilePreferences(new FormData())).toEqual({arstar_profile_role:null,arstar_profile_tools:[],arstar_profile_count:null,arstar_profile_channels:[]})});
 it("reorders without losing or mutating tools",()=>{const items=[{label:"CRM"},{label:"Design Studio"},{label:"Library"},{label:"Plan Studio"}];const result=prioritizeTools(items,"creator");expect(result.map(x=>x.label)).toEqual(["Design Studio","Plan Studio","Library","CRM"]);expect(items[0].label).toBe("CRM");expect(new Set(result)).toEqual(new Set(items));expect(prioritizeTools(items,"admin")).toEqual(items)});
});
