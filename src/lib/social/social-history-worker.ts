import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { importRecentExternalPosts } from "@/lib/social/social-post-import";

/**
 * Completes historic imports and refreshes engagement figures without
 * republishing any content. Runs inside the authenticated analytics worker.
 */
export async function syncAutomaticSocialHistory(limit = 3) {
 const admin = createAdminClient();
 const { data: accounts, error } = await admin
   .from("social_accounts")
   .select("id,brand_id,platform,status,metadata")
   .eq("status","connected")
   .in("platform",["facebook","instagram","bluesky","youtube"]).limit(100);
 if(error)throw new Error("Could not list connected social accounts for history sync.");
 const available=(accounts??[]).filter(a=>!((a.metadata??{}) as Record<string,unknown>).brandmindArchived);
 if(!available.length)return {checked:0,imported:0,failed:0};
 const {data: states,error:stateError}=await admin.from("social_post_import_state")
   .select("social_account_id,history_complete,last_imported_at,last_error")
   .in("social_account_id",available.map(a=>a.id));
 if(stateError)throw new Error("Could not read social history import progress.");
 const byAccount=new Map((states??[]).map(s=>[s.social_account_id,s]));
 const now=Date.now();
 const eligible=available.filter(a=>{
   const state=byAccount.get(a.id);
   if(!state)return true;
   const last=state.last_imported_at?new Date(state.last_imported_at).getTime():0;
   // Resume older history, or refresh the newest page each day.
   const waitMinutes=state.last_error?60:state.history_complete?1440:14;
   return now-last>waitMinutes*60*1000;
 });
 // Import never-seen accounts first, then the least recently refreshed.
 eligible.sort((a,b)=>{
   const at=byAccount.get(a.id)?.last_imported_at||"";
   const bt=byAccount.get(b.id)?.last_imported_at||"";
   return at.localeCompare(bt);
 });
 let imported=0,failed=0;
 for(const account of eligible.slice(0,Math.max(1,Math.min(limit,5)))){
   try{
     const result=await importRecentExternalPosts(account.id,account.brand_id);
     imported+=result.imported;
   }catch(err){
     failed++;
     const message=err instanceof Error?err.message:"Provider did not allow history sync.";
     console.warn("History sync deferred", {platform:account.platform,reason:message.slice(0,160)});
     // Keep errors visible to the workspace rather than fabricating success.
     await admin.from("social_post_import_state").upsert({
       social_account_id:account.id,brand_id:account.brand_id,
       last_error:message.slice(0,240),last_imported_at:new Date().toISOString(),updated_at:new Date().toISOString()
     },{onConflict:"social_account_id"});
   }
 }
 return {checked:Math.min(eligible.length,limit),imported,failed};
}
