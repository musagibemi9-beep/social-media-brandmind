import {describe,it,expect} from "vitest";
import {evaluateShadowAccess,shadowAllowance,previewReservation,type AccessSnapshot} from "./arstarcom-access";
const free:AccessSnapshot={planKey:"free",paymentStatus:"not_configured",membershipVerified:true,resourceVerified:true,scopeVerified:true};
describe("ARSTARCOM shadow access policy",()=>{
 it("keeps basic planning free and campaigns paid",()=>{
 expect(evaluateShadowAccess(free,"planBasic").allowed).toBe(true);
 expect(evaluateShadowAccess(free,"campaignCreate").allowed).toBe(false);
 expect(shadowAllowance("free","campaigns")).toBe(0);
 });
 it("does not grant inactive subscriptions or infer legacy permissions",()=>{
 expect(evaluateShadowAccess({...free,planKey:"pro"},"campaignCreate").reason).toBe("subscription_inactive");
 expect(evaluateShadowAccess({...free,planKey:"legacy"},"planBasic").reason).toBe("legacy_review");
 });
 it("checks resource and scope before commercial access",()=>{
 expect(evaluateShadowAccess({...free,resourceVerified:false},"planBasic").reason).toBe("not_authorized");
 expect(evaluateShadowAccess({...free,scopeVerified:false},"planBasic").allowed).toBe(false);
 });
 it("requires explicit Custom grants and rejects unknown features",()=>{
 const custom={...free,planKey:"custom",paymentStatus:"active"};
 expect(evaluateShadowAccess(custom,"customerEmailDraft").allowed).toBe(false);
 expect(evaluateShadowAccess({...custom,customGrants:["customerEmailDraft"]},"customerEmailDraft").allowed).toBe(true);
 expect(evaluateShadowAccess(free,"unknown").allowed).toBe(false);
 expect(shadowAllowance("custom","aiActions")).toBeNull();
 });
 it("previews committed plus reserved usage without pretending to persist it",()=>{
 expect(previewReservation(50,45,4,2)).toEqual({allowed:false,remaining:1});
 expect(previewReservation(50,45,4,1)).toEqual({allowed:true,remaining:1});
 expect(previewReservation(null,0,0,1).allowed).toBe(false);
 expect(previewReservation(50,0,0,-1).allowed).toBe(false);
 });
});
