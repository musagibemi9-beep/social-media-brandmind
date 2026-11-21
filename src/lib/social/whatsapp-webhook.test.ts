import {describe,it,expect} from "vitest";
import {createHmac} from "node:crypto";
import {validateWhatsAppChallenge,verifyWhatsAppSignature,describeWhatsAppSetup} from "./whatsapp-webhook";
describe("WhatsApp Business webhook security",()=>{
 it("verifies Meta's challenge only for the matching token and mode",()=>{
  const p=new URLSearchParams({"hub.mode":"subscribe","hub.challenge":"123456","hub.verify_token":"private-value"});
  expect(validateWhatsAppChallenge(p,"private-value")).toBe("123456");
  expect(validateWhatsAppChallenge(p,"wrong")).toBeNull();
  expect(validateWhatsAppChallenge(p,undefined)).toBeNull();
  p.set("hub.mode","other");
  expect(validateWhatsAppChallenge(p,"private-value")).toBeNull();
 });
 it("accepts correctly signed raw bytes and rejects altered events",()=>{
  const bytes=Buffer.from('{"object":"whatsapp_business_account"}');
  const signature="sha256="+createHmac("sha256","test-secret").update(bytes).digest("hex");
  expect(verifyWhatsAppSignature(bytes,signature,"test-secret")).toBe(true);
  expect(verifyWhatsAppSignature(Buffer.from(bytes.toString()+" "),signature,"test-secret")).toBe(false);
  expect(verifyWhatsAppSignature(bytes,"sha256=abcd","test-secret")).toBe(false);
  expect(verifyWhatsAppSignature(bytes,signature,undefined)).toBe(false);
 });
 it("never presents webhook setup as completed onboarding",()=>{
  const status=describeWhatsAppSetup({
    WHATSAPP_WEBHOOK_VERIFY_TOKEN:"test",
    META_WHATSAPP_APP_SECRET:"secret",
    WHATSAPP_WEBHOOK_RECEIVER_ENABLED:"true",
  });
  expect(status.webhookConfigured).toBe(true);
  expect(status.signatureConfigured).toBe(true);
  expect(status.receiverEnabled).toBe(true);
  expect(status.inboxProcessorEnabled).toBe(false);
  expect(status.embeddedSignupAvailable).toBe(false);
  expect(status.outboundMessagingAvailable).toBe(false);
 });
});
