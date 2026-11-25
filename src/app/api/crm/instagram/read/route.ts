import {NextResponse} from "next/server";
import {createClient} from "@/lib/supabase/server";
import {createAdminClient} from "@/lib/supabase/admin";
import {getActiveWorkspace,listMyWorkspacesAndBrands} from "@/lib/workspaces/workspace-service";
import {requireVerifiedStepUp} from "@/lib/auth/require-step-up";
import {inboxUuid} from "@/lib/crm/inbox-navigation";
import {validMessengerConversationId} from "@/lib/crm/messenger-policy";
import {instagramMessagingPageId} from "@/lib/crm/instagram-messaging-policy";
import {readInstagramPage} from "@/lib/crm/messenger-read";
import {decryptSocialToken} from "@/lib/social/social-token-crypto";
export const runtime="nodejs";
const response=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{"Cache-Control":"private, no-store"}});
export async function POST(request:Request){
 if(process.env.ARSTARCOM_INSTAGRAM_MESSAGES_READ_ENABLED!=="true")return response({error:"Instagram messaging unavailable."},503);
 try{
 const origin=request.headers.get("origin");
 if(!origin||origin!==new URL(request.url).origin)return response({error:"Request denied."},403);
 const raw=await request.text();if(raw.length>2000)return response({error:"Invalid request."},400);
 let p:{brandId?:unknown;accountId?:unknown;conversation?:unknown};try{p=JSON.parse(raw)}catch{return response({error:"Invalid request."},400)}
 if(!p||!inboxUuid(p.brandId)||!inboxUuid(p.accountId)||(p.conversation!==undefined&&!validMessengerConversationId(p.conversation)))return response({error:"Invalid selection."},400);
 const db=await createClient();const {data:auth,error}=await db.auth.getClaims();
 if(error||!auth?.claims?.sub)return response({error:"Please sign in."},401);
 if(!(await requireVerifiedStepUp()))return response({error:"Complete account verification."},403);
 const group=await getActiveWorkspace(await listMyWorkspacesAndBrands());
 if(!group?.brands.some(b=>b.id===p.brandId&&b.status!=="archived"))return response({error:"Brand unavailable."},403);
 const {data:member,error:memberError}=await db.from("workspace_members").select("role").eq("workspace_id",group.id).eq("user_id",auth.claims.sub).maybeSingle();
 if(memberError||!member||!["owner","admin"].includes(member.role))return response({error:"Administrator access required."},403);
 const accountResult=await db.from("social_accounts").select("id,platform,status,provider_account_id,scopes,metadata,token_expires_at").eq("brand_id",p.brandId).eq("id",p.accountId).maybeSingle();
 if(accountResult.error||!accountResult.data||!instagramMessagingPageId(accountResult.data))return response({error:"Messaging permission required."},403);
 // Read the exact authorized account again; never send a token or provider identifier from the browser.
 const secret=await createAdminClient().from("social_accounts").select("access_token_encrypted,platform,status,provider_account_id,scopes,metadata,token_expires_at").eq("brand_id",p.brandId).eq("id",p.accountId).maybeSingle();
 if(secret.error||!secret.data?.access_token_encrypted||!instagramMessagingPageId(secret.data)||secret.data.provider_account_id!==accountResult.data.provider_account_id)return response({error:"Account unavailable."},403);
 const pageId=instagramMessagingPageId(secret.data);
 if(!pageId||pageId!==instagramMessagingPageId(accountResult.data))return response({error:"Account unavailable."},403);
 const token=await decryptSocialToken(secret.data.access_token_encrypted);
 const result=await readInstagramPage(pageId,secret.data.provider_account_id,token,typeof p.conversation==="string"?p.conversation:undefined);
 return response(result);
 }catch{return response({error:"Unable to read Instagram messages. Check account permissions or contact support."},503)}
}
