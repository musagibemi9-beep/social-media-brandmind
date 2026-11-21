import {describe,it,expect} from "vitest";
import {newWhatsAppSignupState,stateDigest,validSignupState,isMetaMessageOrigin,parseEmbeddedSignupFinish} from "./whatsapp-embedded-signup";
describe("WhatsApp customer signup safety",()=>{
 it("creates unpredictable opaque state and hashes it for storage",()=>{
  const a=newWhatsAppSignupState(),b=newWhatsAppSignupState();
  expect(a).not.toEqual(b);expect(validSignupState(a)).toBe(true);expect(stateDigest(a)).toMatch(/^[a-f0-9]{64}$/);
 });
 it("restricts postMessage origins",()=>{
  expect(isMetaMessageOrigin("https://www.facebook.com")).toBe(true);
  for(const origin of ["http://facebook.com","https://facebook.com.evil.org","https://evil.facebook.com","null"])
   expect(isMetaMessageOrigin(origin)).toBe(false);
 });
 it("accepts only a finished, well-formed signup event",()=>{
  const event={type:"WA_EMBEDDED_SIGNUP",event:"FINISH",data:{waba_id:"12345678",phone_number_id:"87654321"}};
  expect(parseEmbeddedSignupFinish(JSON.stringify(event))).toEqual({wabaId:"12345678",phoneNumberId:"87654321"});
  expect(parseEmbeddedSignupFinish({...event,event:"CANCEL"})).toBeNull();
  expect(parseEmbeddedSignupFinish({type:"WA_EMBEDDED_SIGNUP",event:"FINISH",data:{waba_id:"fake",phone_number_id:"87654321"}})).toBeNull();
 });
});
