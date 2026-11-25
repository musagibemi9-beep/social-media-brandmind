import {describe,it,expect} from "vitest";
import {brandDisplayStatus} from "./brand-display-status";
describe("brand display status",()=>{
 it("shows a used draft brand as Active",()=>expect(brandDisplayStatus("draft",true)).toBe("Active"));
 it("does not treat an unconfigured brand as unusable",()=>expect(brandDisplayStatus("draft",false)).toBe("Available"));
 it("preserves explicitly active and archived lifecycle",()=>{expect(brandDisplayStatus("active",false)).toBe("Active");expect(brandDisplayStatus("archived",true)).toBe("Archived")});
});
