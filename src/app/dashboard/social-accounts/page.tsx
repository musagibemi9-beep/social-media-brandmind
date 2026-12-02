import {notFound,redirect} from "next/navigation";
import Link from "next/link";
import {createClient} from "@/lib/supabase/server";
import {listMyWorkspacesAndBrands,getActiveWorkspace} from "@/lib/workspaces/workspace-service";
export default async function SocialAccountsPage({searchParams}:{searchParams:Promise<{brandId?:string;setup?:string;connected?:string;error?:string;select?:string;publishing?:string;filter?:string}>}){
 const db=await createClient(),{data:auth}=await db.auth.getClaims();
 if(!auth?.claims?.sub)redirect("/login");
 const params=await searchParams,workspaces=await listMyWorkspacesAndBrands(),active=await getActiveWorkspace(workspaces);
 const brands=workspaces.flatMap(w=>w.brands).filter(b=>b.status!=="archived");
 const brand=params.brandId?brands.find(b=>b.id===params.brandId):active?.brands.find(b=>b.status!=="archived");
 if(params.brandId&&!brand)notFound();
 if(!brand)return <main className="ar-workspace-directory"><header className="ar-directory-heading"><h1>Social accounts</h1></header><p>Choose a brand to connect its channels.</p><Link href="/dashboard/brands?setup=1">Manage brands</Link></main>;
 const query=new URLSearchParams();
 for(const key of ["setup","connected","error","select","publishing","filter"] as const){const value=params[key];if(typeof value==="string"&&value.length<=1000)query.set(key,value);}
 redirect("/dashboard/brands/"+encodeURIComponent(brand.id)+"/social-accounts"+(query.size?"?"+query.toString():""));
}
