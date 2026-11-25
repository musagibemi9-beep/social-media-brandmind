import {describe,it,expect} from "vitest";
import {validFollowupDate,localDay} from "./followup-date";
describe("CRM follow-up calendar",()=>{
 it("rejects invalid and impossible dates",()=>{expect(validFollowupDate("2026-02-30")).toBe(false);expect(validFollowupDate("tomorrow")).toBe(false);expect(validFollowupDate("2028-02-29")).toBe(true);});
 it("uses Kampala day at midnight boundary",()=>expect(localDay(new Date("2026-11-25T21:00:00Z"))).toBe("2026-11-26"));
});
