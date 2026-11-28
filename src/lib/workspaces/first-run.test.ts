import {describe,it,expect} from "vitest";
import {firstRunStep} from "./experience-profile";
describe("first-run experience",()=>{
 it("starts a brandless new account at welcome",()=>expect(firstRunStep({},false)).toBe("welcome"));
 it("resumes selected account type at role",()=>expect(firstRunStep({arstar_onboarding_segment:"personal"},false)).toBe("role"));
 it("resumes saved progress",()=>expect(firstRunStep({arstar_onboarding_segment:"business",arstar_onboarding_step:"channels"},false)).toBe("channels"));
 it("allows completed or deliberately skipped users to return",()=>expect(firstRunStep({arstar_onboarding_segment:"business",arstar_onboarding_complete:true},false)).toBeNull());
 it("preserves existing customers",()=>expect(firstRunStep({},true)).toBeNull());
 it("rejects unknown progress values",()=>expect(firstRunStep({arstar_onboarding_segment:"business",arstar_onboarding_step:"invalid"},false)).toBe("role"));
 it("requires account type even if a stale completion flag exists",()=>expect(firstRunStep({arstar_onboarding_complete:true},false)).toBe("welcome"));
});
