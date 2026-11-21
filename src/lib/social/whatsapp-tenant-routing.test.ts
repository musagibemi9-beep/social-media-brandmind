import {describe,it,expect} from "vitest";
import {resolveVerifiedWhatsAppTenant} from "./whatsapp-tenant-routing";
const good={id:"connector-1",brand_id:"business-a",waba_id:"1234567",
  phone_number_id:"7654321",status:"connected",verified_at:"2026-11-20T10:00:00.000Z"};
const event={wabaId:"1234567",phoneNumberId:"7654321"};
describe("WhatsApp webhook business isolation",()=>{
 it("resolves exactly one verified connected business",()=>{
  expect(resolveVerifiedWhatsAppTenant([good],event))
   .toEqual({id:"connector-1",brand_id:"business-a"});
 });
 it("rejects unknown and ambiguous phone mappings",()=>{
  expect(resolveVerifiedWhatsAppTenant([],event)).toBeNull();
  expect(resolveVerifiedWhatsAppTenant(null,event)).toBeNull();
  expect(resolveVerifiedWhatsAppTenant([good,good],event)).toBeNull();
 });
 it("rejects mixed business account and phone IDs",()=>{
  expect(resolveVerifiedWhatsAppTenant([good],{...event,wabaId:"9876543"})).toBeNull();
  expect(resolveVerifiedWhatsAppTenant([good],{...event,phoneNumberId:"9876543"})).toBeNull();
 });
 it("rejects pending, revoked and unverified business accounts",()=>{
  expect(resolveVerifiedWhatsAppTenant([{...good,status:"pending"}],event)).toBeNull();
  expect(resolveVerifiedWhatsAppTenant([{...good,status:"revoked"}],event)).toBeNull();
  expect(resolveVerifiedWhatsAppTenant([{...good,verified_at:null}],event)).toBeNull();
 });
});
