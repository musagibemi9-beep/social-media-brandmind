import {NextResponse} from "next/server";
import {validateWhatsAppChallenge,verifyWhatsAppSignature} from "@/lib/social/whatsapp-webhook";

export const runtime="nodejs";
export async function GET(request:Request){
  const result=validateWhatsAppChallenge(new URL(request.url).searchParams,process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN);
  if(result===null)return new Response("Forbidden",{status:403,headers:{"Cache-Control":"no-store"}});
  return new Response(result,{status:200,headers:{"Content-Type":"text/plain; charset=utf-8","Cache-Control":"no-store"}});
}
export async function POST(request:Request){
  // Do not silently acknowledge and lose a business's messages: the inbox and
  // tenant mapping must be provisioned and verified before delivery is enabled.
  if(process.env.WHATSAPP_WEBHOOK_RECEIVER_ENABLED!=="true"){
    return NextResponse.json({error:"WhatsApp event receiver is not enabled."},{status:503});
  }
  if(!process.env.META_WHATSAPP_APP_SECRET){
    return NextResponse.json({error:"WhatsApp webhook app secret is unavailable."},{status:503});
  }
  const length=Number(request.headers.get("content-length"));
  if(Number.isFinite(length)&&length>512*1024)return NextResponse.json({error:"Payload too large."},{status:413});
  const bytes=Buffer.from(await request.arrayBuffer());
  if(bytes.length>512*1024)return NextResponse.json({error:"Payload too large."},{status:413});
  if(!verifyWhatsAppSignature(bytes,request.headers.get("x-hub-signature-256"),process.env.META_WHATSAPP_APP_SECRET)){
    return NextResponse.json({error:"Invalid signature."},{status:403});
  }
  // Deliberately no event acknowledgement until verified tenant routing and
  // durable, idempotent event storage are implemented. Meta may retry later.
  return NextResponse.json({error:"WhatsApp event processing is not provisioned."},{status:503});
}
