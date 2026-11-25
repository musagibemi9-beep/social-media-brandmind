import {describe,it,expect} from "vitest";
import {parseWebsiteInquiry,safeEmail} from "./website-inquiry";
import {buildEmailDraft} from "./email-eml";
const valid={submissionId:"00000000-0000-4000-8000-000000000001",name:"Example customer",email:"EXAMPLE@example.com",message:"A question",consent:true};
describe("Website intake",()=>{it("requires explicit consent and valid submission ID",()=>{expect(parseWebsiteInquiry(valid)?.email).toBe("example@example.com");expect(parseWebsiteInquiry({...valid,consent:false})).toBeNull();expect(parseWebsiteInquiry({...valid,submissionId:"invalid"})).toBeNull()});it("rejects malformed or oversized fields",()=>{expect(parseWebsiteInquiry({...valid,message:"a".repeat(3001)})).toBeNull();expect(safeEmail("a@example.com\r\nBcc:b@example.com")).toBe(false)})});
describe("Email draft export",()=>{it("encodes subject and body without injectable headers",()=>{const eml=buildEmailDraft("a@example.com","Hi\r\nBcc: b@example.com","Hello");expect(eml).toContain("X-Unsent: 1");expect(eml).not.toContain("\r\nBcc:");expect(eml).toContain("SGVsbG8=");expect(()=>buildEmailDraft("a@example.com\r\nBcc:b@example.com","Hi","Hello")).toThrow()})});
