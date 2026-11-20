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
  return NextResponse.json({...describeWhatsAppSetup(process.env),
    callbackUrl:new URL("/api/social/whatsapp/webhook",request.url).toString(),
    nextStep:"Complete Meta business setup, app verification and account authorization before messages are enabled.",
  },{headers:{"Cache-Control":"no-store"}});
}
