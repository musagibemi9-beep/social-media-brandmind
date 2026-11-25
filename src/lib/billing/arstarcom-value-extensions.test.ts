import {describe,it,expect} from "vitest";
import {proposedValueFeatureAllowed, type VerifiedExtensionGrant} from "./arstarcom-offers";

const now=10000;
const campaign:VerifiedExtensionGrant={workspaceId:"a",group:"campaigns",startsAt:9000,expiresAt:11000,revoked:false};
const allowed=(feature:string,verifiedGrants:readonly VerifiedExtensionGrant[]=[],workspaceId="a")=>proposedValueFeatureAllowed({workspaceId,feature,packageTier:"free",now,verifiedGrants});
describe("free core and standalone value",()=>{
 it("keeps core available without a package",()=>{
  for(const feature of ["draft","publish","planBasic","designBasic","manualExport","connectExternal","basicAnalytics","brandEdit"])expect(allowed(feature)).toBe(true);
 });
 it("keeps free core even for explicitly negotiated packages",()=>{
  expect(proposedValueFeatureAllowed({workspaceId:"a",feature:"draft",packageTier:"custom",now})).toBe(true);
  expect(proposedValueFeatureAllowed({workspaceId:"a",feature:"crm",packageTier:"custom",now})).toBe(false);
 });
 it("denies extra features and unknown actions without a grant",()=>{
  expect(allowed("campaignCreate")).toBe(false);
  expect(allowed("unknown",[campaign])).toBe(false);
  expect(allowed("constructor",[campaign])).toBe(false);
 });
 it("allows an independent scoped extension but not unrelated extras",()=>{
  expect(allowed("campaignCreate",[campaign])).toBe(true);
  expect(allowed("campaignManage",[campaign])).toBe(true);
  expect(allowed("crm",[campaign])).toBe(false);
  expect(allowed("customerEmailSend",[campaign])).toBe(false);
 });
 it("rejects cross-workspace, expired, future and revoked grants",()=>{
  expect(allowed("campaignCreate",[campaign],"b")).toBe(false);
  expect(allowed("campaignCreate",[{...campaign,expiresAt:now}])).toBe(false);
  expect(allowed("campaignCreate",[{...campaign,startsAt:now+1}])).toBe(false);
  expect(allowed("campaignCreate",[{...campaign,revoked:true}])).toBe(false);
 });
 it("preserves explicit commercial bundle decisions",()=>{
  expect(proposedValueFeatureAllowed({workspaceId:"a",feature:"campaignCreate",packageTier:"pro",now})).toBe(true);
  expect(proposedValueFeatureAllowed({workspaceId:"a",feature:"crm",packageTier:"plus",now})).toBe(false);
 });
});
