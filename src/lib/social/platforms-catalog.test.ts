import {describe,it,expect} from "vitest";
import {isRequestableSocialConnector,connectorDisclosure,ACTIVE_SOCIAL_CONNECTORS} from "./platforms-catalog";
describe("Social integration readiness",()=>{
 it("distinguishes implemented adapters from planned ones",()=>{
  expect(ACTIVE_SOCIAL_CONNECTORS).toHaveLength(10);
  expect(isRequestableSocialConnector("youtube")).toBe(false);
  expect(isRequestableSocialConnector("pinterest")).toBe(false);
  expect(isRequestableSocialConnector("telegram")).toBe(true);
  expect(isRequestableSocialConnector("facebook")).toBe(false);
  expect(isRequestableSocialConnector("threads")).toBe(false);
  expect(isRequestableSocialConnector("../../internal")).toBe(false);
 });
 it("does not overclaim TikTok approval or X billing",()=>{
  expect(connectorDisclosure("tiktok")).toMatch(/review/);
  expect(connectorDisclosure("x")).toMatch(/billing/);
  expect(connectorDisclosure("youtube")).toMatch(/Uploads are disabled/);
  expect(connectorDisclosure("pinterest")).toMatch(/approval/);
 });
});
