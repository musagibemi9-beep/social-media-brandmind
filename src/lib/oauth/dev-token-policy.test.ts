import { describe, expect, it } from "vitest";
import { allowLocalMcpDevelopmentToken } from "./dev-token-policy";

describe("BrandMind remote-agent developer credentials are local-only",()=>{
 const token="example-local-token",user="00000000-0000-4000-8000-000000000001";
 it("allows explicit local development configuration only",()=>{
  expect(allowLocalMcpDevelopmentToken({NODE_ENV:"development",BRANDMIND_MCP_DEV_TOKEN:token,BRANDMIND_MCP_USER_ID:user})).toBe(true);
 });
 it.each(["production","test","preview",undefined])("rejects developer bypass in %s",environment=>{
  expect(allowLocalMcpDevelopmentToken({NODE_ENV:environment,BRANDMIND_MCP_DEV_TOKEN:token,BRANDMIND_MCP_USER_ID:user})).toBe(false);
 });
 it("rejects missing secret or missing fixed user even locally",()=>{
  expect(allowLocalMcpDevelopmentToken({NODE_ENV:"development",BRANDMIND_MCP_DEV_TOKEN:token})).toBe(false);
  expect(allowLocalMcpDevelopmentToken({NODE_ENV:"development",BRANDMIND_MCP_USER_ID:user})).toBe(false);
 });
});
