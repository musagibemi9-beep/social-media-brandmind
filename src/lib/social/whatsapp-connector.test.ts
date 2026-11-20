import {describe,it,expect} from "vitest";
import {ACTIVE_SOCIAL_CONNECTORS,REQUESTABLE_SOCIAL_CONNECTORS,isRequestableSocialConnector,connectorDisclosure} from "./platforms-catalog";
describe("WhatsApp Business connector status",()=>{
 it("offers request rather than false OAuth connection",()=>{
  expect(isRequestableSocialConnector("whatsapp_business")).toBe(true);
  expect(ACTIVE_SOCIAL_CONNECTORS.includes("whatsapp_business" as never)).toBe(false);
  expect(connectorDisclosure("whatsapp_business")).toContain("webhook");
  expect(REQUESTABLE_SOCIAL_CONNECTORS).toContain("whatsapp_business");
 });
});
