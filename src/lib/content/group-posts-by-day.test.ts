import {describe,it,expect} from "vitest";
import {groupPostsByDay} from "./group-posts-by-day";
describe("date grouping",()=>{
 it("groups by Kampala day and sorts newest first",()=>{
 const items=[{id:1,date:"2026-11-24T20:59:00Z"},{id:2,date:"2026-11-24T21:01:00Z"},{id:3,date:"2026-11-25T03:00:00Z"},{id:4,date:null}];
 const groups=groupPostsByDay(items,x=>x.date,new Date("2026-11-25T04:00:00Z"));
 expect(groups.map(g=>g.label)).toEqual(["Today","Yesterday","Earlier · Date unavailable"]);
 expect(groups[0].items.map(x=>x.id)).toEqual([3,2]);
 });
});
