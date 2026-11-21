import {describe,it,expect} from "vitest";
import {normalizeWhatsAppMessages,normalizeWhatsAppStatuses} from "./whatsapp-message-normalization";
describe("WhatsApp inbox normalization",()=>{
 it("transforms provider text without confusing a tenant identifier",()=>{
  expect(normalizeWhatsAppMessages({messages:[{id:"wamid.123456",from:"256700123456",type:"text",text:{body:"Hello"},timestamp:"1795200000"}]}))
   .toEqual([{providerId:"wamid.123456",customerWaId:"256700123456",
    mediaType:"text",body:"Hello",providerTimestamp:new Date(1795200000000).toISOString()}]);
 });
 it("accepts status-only events without creating messages",()=>{
  expect(normalizeWhatsAppMessages({statuses:[{id:"wamid.123456",status:"read"}]})).toEqual([]);
  expect(normalizeWhatsAppStatuses({statuses:[{id:"wamid.123456",status:"read",timestamp:"1795200000"}]}))
   .toMatchObject([{providerId:"wamid.123456",status:"read"}]);
 });
 it("blocks missing sender, unknown status and excessively long body",()=>{
  expect(normalizeWhatsAppMessages({messages:[{id:"wamid.123456",type:"text",text:{body:"Hello"}}]})).toBeNull();
  expect(normalizeWhatsAppMessages({messages:[{id:"wamid.123456",from:"256700123456",type:"text",text:{body:"x".repeat(12001)}}]})).toBeNull();
  expect(normalizeWhatsAppStatuses({statuses:[{id:"wamid.123456",status:"not_a_provider_status"}]})).toBeNull();
 });
 it("keeps attachment metadata out of the human-readable message body",()=>{
  expect(normalizeWhatsAppMessages({messages:[{id:"wamid.123456",from:"256700123456",type:"image",image:{id:"media.123"}}]}))
  .toMatchObject([{body:null,mediaType:"image"}]);
 });
});
