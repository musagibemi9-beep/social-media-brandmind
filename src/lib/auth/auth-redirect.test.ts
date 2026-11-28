import {describe,it,expect} from "vitest";
import {safeLocalNext,trustedAuthOrigin} from "./auth-redirect";
describe("Auth redirects are same-site and host constrained",()=>{
 it("rejects external or protocol-relative navigation",()=>{
  for(const p of ["//evil.example","\\evil.test","https://evil.example","/%0a//bad"]) {
   expect(safeLocalNext(p)).not.toContain("evil.example");
  }
 });
 it("preserves approved local application routes",()=>{
  expect(safeLocalNext("/ideation-studio")).toBe("/ideation-studio");
  expect(safeLocalNext("/dashboard/content?status=draft")).toBe("/dashboard/content?status=draft");
 });
 it("accepts only the linked Vercel project and local development",()=>{
  expect(trustedAuthOrigin("social-media-brandmind-lit23two6-financial-os3.vercel.app","https"))
    .toBe("https://social-media-brandmind-lit23two6-financial-os3.vercel.app");
  expect(trustedAuthOrigin("arstarcom.vercel.app","https")).toBe("https://arstarcom.vercel.app");
  expect(trustedAuthOrigin("arstarcom.vercel.app.evil.com","https")).toBeNull();
  expect(trustedAuthOrigin("arstarcom.vercel.app","http")).toBeNull();
  expect(trustedAuthOrigin("evil.vercel.app","https")).toBeNull();
  expect(trustedAuthOrigin("social-media-brandmind.vercel.app.evil.com","https")).toBeNull();
  expect(trustedAuthOrigin("localhost:3000","http")).toBe("http://localhost:3000");
 });
});
