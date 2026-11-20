import {NextResponse} from "next/server";
import {createClient} from "@/lib/supabase/server";
import {getActiveWorkspace,listMyWorkspacesAndBrands} from "@/lib/workspaces/workspace-service";
import {importRecentExternalPosts} from "@/lib/social/social-post-import";
import {createAdminClient} from "@/lib/supabase/admin";

export const runtime="nodejs";
export const maxDuration=60;

async function context(){
 const supabase=await createClient();const {data,error}=await supabase.auth.getClaims();
 if(error||!data?.claims?.sub)return null;
 const workspaces=await listMyWorkspacesAndBrands();const workspace=await getActiveWorkspace(workspaces);
 if(!workspace)return null;
 return {supabase,workspace,uid:String(data.claims.sub),brandIds:workspace.brands.map(b=>b.id)};
}

export async function GET(request:Request){
 const user=await context();if(!user)return NextResponse.json({error:"Sign in to view posts."},{status:401});
 const url=new URL(request.url);const brandId=url.searchParams.get("brandId");
 if(brandId&&!user.brandIds.includes(brandId))return NextResponse.json({error:"Brand is not in your workspace."},{status:403});
 const ids=brandId?[brandId]:user.brandIds;if(!ids.length)return NextResponse.json({posts:[],total:0});
 const page=Math.max(1,Math.min(100,Number(url.searchParams.get("page"))||1));
 const admin=createAdminClient();
 const {data,error,count}=await admin.from("social_post_archive")
  .select("id,brand_id,social_account_id,platform,provider_post_id,caption,permalink,media_url,published_at,metrics,synced_at",{count:"exact"})
  .in("brand_id",ids).order("published_at",{ascending:false}).range((page-1)*24,page*24-1);
 if(error)return NextResponse.json({error:"Unable to read imported posts."},{status:500});
 return NextResponse.json({posts:data||[],total:count||0,page},{headers:{"Cache-Control":"no-store"}});
}

export async function POST(request:Request){
 const user=await context();if(!user)return NextResponse.json({error:"Sign in to import posts."},{status:401});
 const body=await request.json().catch(()=>({})) as Record<string,unknown>;
 const brandId=typeof body.brandId==="string"?body.brandId:"",accountId=typeof body.accountId==="string"?body.accountId:"";
 if(!brandId||!accountId||!user.brandIds.includes(brandId))return NextResponse.json({error:"Choose one of your workspace's social accounts."},{status:403});
 const {data:membership}=await user.supabase.from("workspace_members").select("role").eq("workspace_id",user.workspace.id).eq("user_id",user.uid).maybeSingle();
 if(!membership||!["owner","admin"].includes(membership.role))return NextResponse.json({error:"Only workspace owners or admins can import account history."},{status:403});
 try{
  const result=await importRecentExternalPosts(accountId,brandId);
  return NextResponse.json({ok:true,...result},{headers:{"Cache-Control":"no-store"}});
 }catch(e){return NextResponse.json({error:e instanceof Error?e.message:"Historical import failed."},{status:400});}
}
