import { describe,expect,it } from "vitest";
import { getProviderFailureAdvice } from "./provider-error-guidance";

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
});
