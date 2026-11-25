import {describe,it,expect} from "vitest";
import {inboxHref,inboxState,inboxPage,inboxUuid} from "./inbox-navigation";
describe("CRM inbox navigation",()=>{
 it("normalizes state and pages",()=>{expect(inboxState("open")).toBe("open");expect(inboxState("unknown")).toBe("all");expect(inboxPage("0")).toBe(1);expect(inboxPage("9999")).toBe(1000);expect(inboxPage("2.5")).toBe(1);});
 it("rejects malformed IDs",()=>{expect(inboxUuid("../contact")).toBe(false);expect(inboxUuid("00000000-0000-4000-8000-000000000001")).toBe(true)});
 it("preserves selected brand and filter",()=>expect(inboxHref({brand:"a&b",state:"pending",page:2,conversation:"c"})).toBe("/dashboard/crm/inbox?brand=a%26b&state=pending&page=2&conversation=c"));
});
