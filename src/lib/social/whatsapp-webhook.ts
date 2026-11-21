import {createHmac, timingSafeEqual} from "node:crypto";

/** A webhook is not a connected WhatsApp Business account. */
export function validateWhatsAppChallenge(params:URLSearchParams,token:string|undefined):string|null {
  if(!token||params.get("hub.mode")!=="subscribe")return null;
  const challenge=params.get("hub.challenge"),supplied=params.get("hub.verify_token");
  if(!challenge||!supplied||challenge.length>512)return null;
  const first=Buffer.from(supplied,"utf8"),second=Buffer.from(token,"utf8");
  if(first.length!==second.length||!timingSafeEqual(first,second))return null;
  return challenge;
}
export function verifyWhatsAppSignature(payload:Buffer,signature:string|null,appSecret:string|undefined):boolean {
  if(!appSecret||!signature||!/^sha256=[0-9a-f]{64}$/i.test(signature))return false;
  const supplied=Buffer.from(signature.slice(7),"hex");
  const expected=createHmac("sha256",appSecret).update(payload).digest();
  return supplied.length===expected.length&&timingSafeEqual(supplied,expected);
}
export function describeWhatsAppSetup(env:Record<string,string|undefined>){
  return {
    webhookConfigured:Boolean(env.WHATSAPP_WEBHOOK_VERIFY_TOKEN),
    signatureConfigured:Boolean(env.META_WHATSAPP_APP_SECRET),
    receiverEnabled:env.WHATSAPP_WEBHOOK_RECEIVER_ENABLED==="true",
    inboxProcessorEnabled:env.WHATSAPP_INBOX_PROCESSOR_ENABLED==="true",
    webhookReady:Boolean(env.WHATSAPP_WEBHOOK_VERIFY_TOKEN&&env.META_WHATSAPP_APP_SECRET&&env.WHATSAPP_WEBHOOK_RECEIVER_ENABLED==="true"),
    embeddedSignupAvailable:Boolean(env.WHATSAPP_EMBEDDED_SIGNUP_ENABLED==="true"&&env.META_WHATSAPP_APP_ID&&env.META_WHATSAPP_SIGNUP_CONFIG_ID&&env.META_WHATSAPP_APP_SECRET),
    outboundMessagingAvailable:false,
    connectionStatus:"awaiting_business_authorization" as const,
  };
}
