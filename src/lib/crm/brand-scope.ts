import "server-only";
import {createClient} from "@/lib/supabase/server";
import {getActiveWorkspace,listMyWorkspacesAndBrands} from "@/lib/workspaces/workspace-service";
import {requireVerifiedStepUp} from "@/lib/auth/require-step-up";
import {inboxUuid} from "./inbox-navigation";
export async function crmBrandScope(brandId:unknown,adminOnly=false){
 if(!inboxUuid(brandId))return null;
 const db=await createClient();const {data:auth,error}=await db.auth.getClaims();
 if(error||!auth?.claims?.sub)return null;
 const group=await getActiveWorkspace(await listMyWorkspacesAndBrands());
 const brand=group?.brands.find(b=>b.id===brandId&&b.status!=="archived");
 if(!group||!brand)return null;
 const role=await db.from("workspace_members").select("role").eq("workspace_id",group.id).eq("user_id",auth.claims.sub).maybeSingle();
 if(role.error||!role.data)return null;
 if(adminOnly&&(!["owner","admin"].includes(role.data.role)||!(await requireVerifiedStepUp())))return null;
 return {db,brand,userId:auth.claims.sub};
}
