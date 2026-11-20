import {describe,it,expect} from "vitest";
import {extractWhatsAppInboundChanges} from "./whatsapp-inbound";
const callback=(id="123456",phone="123456789")=>({
 object:"whatsapp_business_account",entry:[{id,changes:[{field:"messages",value:{
  metadata:{phone_number_id:phone},messages:[{id:"wamid.ONE",from:"2567xxxxxx",type:"text",text:{body:"Hello"}}],
 }}]}],
});
describe("WhatsApp inbound tenant routing and replay",()=>{
 it("extracts Meta WABA + phone mapping, not a user-submitted BrandMind ID",()=>{
  const parsed=extractWhatsAppInboundChanges(callback());
  expect(parsed).toHaveLength(1);expect(parsed?.[0]).toMatchObject({wabaId:"123456",phoneNumberId:"123456789",field:"messages"});
  expect(parsed?.[0].eventKey).toMatch(/^[0-9a-f]{64}$/);
 });
 it("produces stable event identity for retries and distinct identity for other tenants",()=>{
  const a=extractWhatsAppInboundChanges(callback())?.[0].eventKey;
  expect(extractWhatsAppInboundChanges(callback())?.[0].eventKey).toBe(a);
  expect(extractWhatsAppInboundChanges(callback("987654"))?.[0].eventKey).not.toBe(a);
 });
 it("parses multi-business batches without collapsing their identifiers",()=>{
  const first=callback();const second=callback("987654","987654321");
  const changes=extractWhatsAppInboundChanges({object:"whatsapp_business_account",entry:[...first.entry,...second.entry]});
  expect(changes?.map(x=>x.wabaId)).toEqual(["123456","987654"]);
  expect(changes?.map(x=>x.phoneNumberId)).toEqual(["123456789","987654321"]);
 });
 it("rejects unknown shapes, missing phone metadata and malformed identifiers",()=>{
  expect(extractWhatsAppInboundChanges(null)).toBeNull();
  expect(extractWhatsAppInboundChanges({object:"page",entry:[]})).toBeNull();
  expect(extractWhatsAppInboundChanges(callback("not-valid"))).toBeNull();
  expect(extractWhatsAppInboundChanges(callback("123456","not-a-phone"))).toBeNull();
  expect(extractWhatsAppInboundChanges({...callback(),entry:[{id:"123456",changes:[{field:"messages",value:{}}]}]})).toBeNull();
 });
});
