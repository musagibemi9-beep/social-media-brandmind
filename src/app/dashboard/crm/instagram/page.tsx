import Link from "next/link";
import AppIcon from "@/components/app-icon";
import CrmNav from "../crm-nav";
import {createClient} from "@/lib/supabase/server";
import {getActiveWorkspace,listMyWorkspacesAndBrands} from "@/lib/workspaces/workspace-service";
import {instagramAccountEligible,instagramMissingScopes} from "@/lib/crm/instagram-messaging-policy";
import MessengerReader from "../messenger/messenger-reader";
export const dynamic="force-dynamic";
export default async function InstagramMessagesPage({searchParams}:{searchParams:Promise<{brand?:string;account?:string}>}){
 const p=await searchParams;const db=await createClient();const {data:auth,error}=await db.auth.getClaims();
 if(error||!auth?.claims?.sub)return <main>Please sign in.</main>;
 const group=await getActiveWorkspace(await listMyWorkspacesAndBrands());const brand=p.brand?group?.brands.find(b=>b.id===p.brand):group?.brands[0];
 if(!brand||!group)return <main className="ar-crm-compact"><p>Brand unavailable.</p><Link href="/dashboard/brands">Brands</Link></main>;
 const [membership,accounts]=await Promise.all([db.from("workspace_members").select("role").eq("workspace_id",group.id).eq("user_id",auth.claims.sub).maybeSingle(),db.from("social_accounts").select("id,account_name,platform,status,provider_account_id,scopes,metadata,token_expires_at").eq("brand_id",brand.id).eq("platform","instagram").limit(100)]);
 const rows=(accounts.data??[]).filter(a=>!(a.metadata as Record<string,unknown>|null)?.brandmindArchived);
 const canAdmin=!membership.error&&["owner","admin"].includes(membership.data?.role??"")&&brand.status!=="archived";
 const enabled=process.env.ARSTARCOM_INSTAGRAM_MESSAGES_READ_ENABLED==="true";
 const selected=rows.find(a=>a.id===p.account);
 return <main className="ar-crm-compact ar-unified-inbox"><header className="ar-simple-header"><h1>Instagram messages</h1><div className="ar-header-actions"><Link href={"/dashboard/crm/inbox?brand="+encodeURIComponent(brand.id)}>Inbox</Link><Link href="/support"><AppIcon name="headset" size={15}/> Support</Link></div></header><CrmNav view="inbox" brandId={brand.id}/>
 <section><h2>Instagram accounts</h2>{accounts.error?<p>Accounts unavailable.</p>:!rows.length?<Link href="/dashboard/social-accounts">Connect Instagram</Link>:<div className="ar-crm-contact-grid">{rows.map(a=><article className="ar-lead-card" key={a.id}><strong>{a.account_name||"Instagram account"}</strong><small>{instagramAccountEligible(a)?"Permission recorded · not verified":instagramMissingScopes(a.scopes).length?"Messaging permission required":"Account unavailable"}</small>{enabled&&canAdmin&&instagramAccountEligible(a)&&<Link href={"/dashboard/crm/instagram?brand="+encodeURIComponent(brand.id)+"&account="+encodeURIComponent(a.id)}>Open inbox</Link>}{instagramMissingScopes(a.scopes).length>0&&<details><summary>Connection help</summary><p>Messaging access requires a Facebook-linked professional account and approved Meta permissions. Direct Instagram Login is not supported here.</p></details>}</article>)}</div>}</section>
 {!enabled?<p role="status">Instagram messaging unavailable.</p>:!canAdmin?<p>Administrator access required.</p>:selected&&instagramAccountEligible(selected)?<MessengerReader key={selected.id} brandId={brand.id} accountId={selected.id} channel="instagram"/>:null}
 </main>
}
