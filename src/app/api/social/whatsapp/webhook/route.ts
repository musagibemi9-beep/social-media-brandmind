import {NextResponse} from "next/server";
import {validateWhatsAppChallenge,verifyWhatsAppSignature} from "@/lib/social/whatsapp-webhook";
import {persistVerifiedWhatsAppEvents} from "@/lib/social/whatsapp-inbound-storage";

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
  // ACK only after the signed batch has been durably staged for verified tenants.
  // The receiver stays disabled until the processor and customer inbox are ready.
  try{
    const result=await persistVerifiedWhatsAppEvents(JSON.parse(bytes.toString("utf8")) as unknown);
    if(!result.ok){
      const status=result.reason==="invalid"?400:503;
      return NextResponse.json({error:"WhatsApp event was not accepted for an authorized business."},{status});
    }
    return NextResponse.json({accepted:true},{status:200});
  }catch{
    return NextResponse.json({error:"WhatsApp event could not be stored."},{status:503});
  }
}
