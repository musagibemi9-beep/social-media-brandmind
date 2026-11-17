import {createClient} from "@/lib/supabase/server";
import {listMyWorkspacesAndBrands,getActiveWorkspace} from "@/lib/workspaces/workspace-service";
import DesignStudio from "./editor";
export default async function DesignStudioPage(){
 const supabase=await createClient();
 const {data}=await supabase.auth.getClaims();
 const workspace=await getActiveWorkspace(await listMyWorkspacesAndBrands());
 const brands=(workspace?.brands??[]).map(b=>({id:b.id,name:b.name}));
 return <DesignStudio key={workspace?.id??"none"} accountScope={String(data?.claims?.sub??"")} workspaceId={workspace?.id??""} brands={brands}/>;
}
