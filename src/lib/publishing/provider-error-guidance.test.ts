import { describe,expect,it } from "vitest";
import { getProviderFailureAdvice, isProviderAuthorizationRevokedError } from "./provider-error-guidance";

describe("safe actionable publishing failure guidance",()=>{
 it("identifies X 402 as an account billing limitation, not a retryable post error",()=>{
  const a=getProviderFailureAdvice("x","X publish failed (402).");
  expect(a).toMatchObject({category:"billing",safeToRetry:false});
  expect(a.action).toMatch(/API plan|billing/);
 });
 it("explains failed Facebook and Instagram image jobs",()=>{
  expect(getProviderFailureAdvice("facebook","Missing or invalid image file code=324").category).toBe("media");
  expect(getProviderFailureAdvice("instagram","Only photo or video can be accepted as media type. code=9004").category).toBe("media");
 });
 it("marks uncertain timeouts for receipt verification",()=>{
  const a=getProviderFailureAdvice("bluesky","Publication could not be confirmed after timeout.");
  expect(a).toMatchObject({category:"unconfirmed",safeToRetry:false});
  expect(a.action).toMatch(/Never retry blindly/);
 });
 it("recognizes permission and throttling errors",()=>{
  expect(getProviderFailureAdvice("linkedin","Unauthorized (401)").category).toBe("authorization");
  expect(getProviderFailureAdvice("facebook","Rate limit 429").category).toBe("rate_limit");
 });
 it("avoids false certainty for unrecognized provider errors",()=>{
  expect(getProviderFailureAdvice("tiktok",null)).toMatchObject({category:"unknown",safeToRetry:false});
 });
 it("classifies Meta code=190 / missing pages permissions and 401 as revoked authorization without misclassifying media 324/9004 or billing 402",()=>{
  expect(isProviderAuthorizationRevokedError("facebook",400,{error:{code:190,message:"Error validating access token"}})).toBe(true);
  expect(isProviderAuthorizationRevokedError("instagram",400,{error:{code:200,message:"Any of the pages_read_engagement, pages_manage_metadata permissions"}})).toBe(true);
  expect(isProviderAuthorizationRevokedError("linkedin",401,{})).toBe(true);
  expect(isProviderAuthorizationRevokedError("facebook",400,{error:{code:324,message:"Missing or invalid image file"}})).toBe(false);
  expect(isProviderAuthorizationRevokedError("instagram",400,{error:{code:9004,message:"Only photo or video can be accepted"}})).toBe(false);
  expect(isProviderAuthorizationRevokedError("x",402,{error:"Payment required"})).toBe(false);
 });
});
