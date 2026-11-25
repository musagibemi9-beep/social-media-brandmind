import Link from "next/link";
import {createClient} from "@/lib/supabase/server";
import {getActiveWorkspace,listMyWorkspacesAndBrands} from "@/lib/workspaces/workspace-service";
export const dynamic="force-dynamic";
export default async function LinkedInPages({searchParams}:{searchParams:Promise<{brand?:string}>}){
 const p=await searchParams;const db=await createClient();const {data:auth,error}=await db.auth.getClaims();
 if(error||!auth?.claims?.sub)return <main>Please sign in.</main>;
 const group=await getActiveWorkspace(await listMyWorkspacesAndBrands());
 const brand=group?.brands.find(b=>b.id===p.brand);
 if(!group||!brand)return <main className="p-4">Select a brand. <Link href="/dashboard/social-accounts">Social accounts</Link></main>;
 const role=await db.from("workspace_members").select("role").eq("workspace_id",group.id).eq("user_id",auth.claims.sub).maybeSingle();
 const enabled=process.env.LINKEDIN_PAGE_CONNECTIONS_ENABLED==="true"&&!role.error&&["owner","admin"].includes(role.data?.role??"")&&brand.status!=="archived";
 return <main className="ar-crm-compact"><header className="ar-simple-header"><h1>LinkedIn company Pages</h1><Link href={"/dashboard/brands/"+brand.id+"/social-accounts"}>Social accounts</Link></header><section><h2>{brand.name}</h2>{enabled?<Link href={"/api/social/oauth/linkedin/start?mode=pages&brandId="+encodeURIComponent(brand.id)}>Authorize and choose Pages</Link>:<p>Page authorization unavailable.</p>}<details><summary>Connection help</summary><p>LinkedIn Community Management approval and an authorized Page administrator are required. Personal profiles connect separately.</p><Link href="/support">Contact support</Link></details></section></main>;
}
