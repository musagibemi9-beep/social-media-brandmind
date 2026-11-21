import {NextResponse} from "next/server";
import {createClient} from "@/lib/supabase/server";
import {getActiveWorkspace,listMyWorkspacesAndBrands} from "@/lib/workspaces/workspace-service";
import {describeWhatsAppSetup} from "@/lib/social/whatsapp-webhook";

export async function GET(request:Request){
  const db=await createClient();
  const {data:auth,error}=await db.auth.getClaims();
  if(error||!auth?.claims?.sub)return NextResponse.json({error:"Authentication required."},{status:401});
  const selected=new URL(request.url).searchParams.get("brandId");
  const workspace=await getActiveWorkspace(await listMyWorkspacesAndBrands());
  if(!selected||!workspace?.brands.some(b=>b.id===selected))
    return NextResponse.json({error:"Select a brand in the current workspace."},{status:403});
  const {error:storageError}=await db.from("brandmind_whatsapp_connections").select("id",{head:true}).limit(1);
  return NextResponse.json({...describeWhatsAppSetup(process.env),storageAvailable:!storageError,
    callbackUrl:"https://social-media-brandmind.vercel.app/api/social/whatsapp/webhook",
    nextStep:"Webhook verification is separate from incoming messages. Configure Meta app signature secret, secure inbox storage, authorized phone mapping and tests before enabling the receiver.",
  },{headers:{"Cache-Control":"no-store"}});
}
