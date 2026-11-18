import {describe,it,expect} from "vitest";
import {cloudGate,cloudGateMessages} from "./cloud-gate";
const configured={BRANDMIND_CLOUD_ADMIN_APPROVED:"true",BRANDMIND_CLOUD_FREE_PLAN_VERIFIED:"true",CLOUDFLARE_ACCOUNT_ID:"a".repeat(32),CLOUDFLARE_API_TOKEN:"mock-token",BRANDMIND_CLOUD_APPROVED_OPERATORS:"mock-approved-user"};
describe("cloud pilot gate",()=>{
 it("distinguishes administrator review from credentials",()=>{
  expect(cloudGate({...configured,BRANDMIND_CLOUD_ADMIN_APPROVED:undefined},"mock-approved-user")).toBe("CLOUD_ADMIN_REVIEW_REQUIRED");
  expect(cloudGate({...configured,CLOUDFLARE_API_TOKEN:undefined},"mock-approved-user")).toBe("CLOUD_CREDENTIALS_MISSING");
 });
 it("requires free-plan confirmation",()=>{
  expect(cloudGate({...configured,BRANDMIND_CLOUD_FREE_PLAN_VERIFIED:undefined},"mock-approved-user")).toBe("CLOUD_FREE_PLAN_REVIEW_REQUIRED");
 });
 it("rejects unapproved and empty operator identities",()=>{
  expect(cloudGate(configured,"not-approved")).toBe("CLOUD_OPERATOR_NOT_APPROVED");
  expect(cloudGate(configured,"")).toBe("CLOUD_OPERATOR_NOT_APPROVED");
 });
 it("requires every gate and never exposes secrets in messages",()=>{
  expect(cloudGate(configured,"mock-approved-user")).toBe("CLOUD_READY");
  expect(Object.values(cloudGateMessages).join(" ")).not.toContain("mock-token");
 });
});
