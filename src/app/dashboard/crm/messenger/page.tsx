import Link from "next/link";
import AppIcon from "@/components/app-icon";
import CrmNav from "../crm-nav";
import {createClient} from "@/lib/supabase/server";
import {getActiveWorkspace,listMyWorkspacesAndBrands} from "@/lib/workspaces/workspace-service";
import {messengerAccountEligible,messengerMissingScopes} from "@/lib/crm/messenger-policy";
import MessengerReader from "./messenger-reader";
export const dynamic="force-dynamic";
export default async function MessengerPage({searchParams}:{searchParams:Promise<{brand?:string;account?:string}>}){
 const p=await searchParams;const db=await createClient();const {data:auth,error}=await db.auth.getClaims();
 if(error||!auth?.claims?.sub)return <main>Please sign in.</main>;
 const group=await getActiveWorkspace(await listMyWorkspacesAndBrands());const brand=p.brand?group?.brands.find(b=>b.id===p.brand):group?.brands[0];
 if(!brand||!group)return <main className="ar-crm-compact"><p>Brand unavailable.</p><Link href="/dashboard/brands">Brands</Link></main>;
 const [membership,accounts]=await Promise.all([db.from("workspace_members").select("role").eq("workspace_id",group.id).eq("user_id",auth.claims.sub).maybeSingle(),db.from("social_accounts").select("id,account_name,platform,status,provider_account_id,scopes,metadata,token_expires_at").eq("brand_id",brand.id).eq("platform","facebook").limit(100)]);
 const rows=(accounts.data??[]).filter(a=>!(a.metadata as Record<string,unknown>|null)?.brandmindArchived);
 const canAdmin=!membership.error&&["owner","admin"].includes(membership.data?.role??"")&&brand.status!=="archived";
 const enabled=process.env.ARSTARCOM_MESSENGER_READ_ENABLED==="true";
 const selected=rows.find(a=>a.id===p.account);
 return <main className="ar-crm-compact ar-unified-inbox"><header className="ar-simple-header"><h1>Messenger</h1><div className="ar-header-actions"><Link href={"/dashboard/crm/inbox?brand="+encodeURIComponent(brand.id)}>Inbox</Link><Link href="/support"><AppIcon name="headset" size={15}/> Support</Link></div></header><CrmNav view="inbox" brandId={brand.id}/>
 <section><h2>Facebook Pages</h2>{accounts.error?<p>Accounts unavailable.</p>:!rows.length?<Link href="/dashboard/social-accounts">Connect Facebook</Link>:<div className="ar-crm-contact-grid">{rows.map(a=><article className="ar-lead-card" key={a.id}><strong>{a.account_name||"Facebook Page"}</strong><small>{messengerAccountEligible(a)?"Permission recorded · not verified":messengerMissingScopes(a.scopes).length?"Messaging permission required":"Account unavailable"}</small>{enabled&&canAdmin&&messengerAccountEligible(a)&&<Link href={"/dashboard/crm/messenger?brand="+encodeURIComponent(brand.id)+"&account="+encodeURIComponent(a.id)}>Open inbox</Link>}{messengerMissingScopes(a.scopes).length>0&&<details><summary>Connection help</summary><p>Messaging access must be approved in Meta before reading conversations.</p></details>}</article>)}</div>}</section>
 {!enabled?<p role="status">Messenger reading unavailable.</p>:!canAdmin?<p>Administrator access required.</p>:selected&&messengerAccountEligible(selected)?<MessengerReader key={selected.id} brandId={brand.id} accountId={selected.id}/>:null}
 </main>
}
