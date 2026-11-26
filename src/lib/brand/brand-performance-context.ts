import "server-only";
import {getLatestSocialPerformance} from "@/lib/analytics/social-performance";
import {createAdminClient} from "@/lib/supabase/admin";
const fields=["reach","impressions","likes","comments","shares","saves","clicks","video_views"] as const;
function measurements(rows:readonly Record<string,unknown>[],keys:readonly string[]){
 return Object.fromEntries(keys.map(key=>{const values=rows.map(r=>r[key]).filter((v):v is number=>typeof v==="number"&&Number.isFinite(v)&&v>=0);return [key,{value:values.length?values.reduce((a,b)=>a+b,0):null,measuredPosts:values.length}]}));
}
/** Internal read-only helper. Call only AFTER authorization for this exact nonarchived brand. */
export async function getVerifiedBrandPerformance(brandId:string){
 const since=new Date(Date.now()-30*86400000).toISOString();
 const db=createAdminClient();
 const [snap,history]=await Promise.allSettled([
  getLatestSocialPerformance({brandIds:[brandId],days:30}),
  db.from("social_post_archive").select("metrics,published_at,synced_at",{count:"exact"}).eq("brand_id",brandId).gte("published_at",since).lte("published_at",new Date().toISOString()).order("published_at",{ascending:false}).limit(1000)
 ]);
 const latest=snap.status==="fulfilled"?snap.value:null;
 const imported=history.status==="fulfilled"&&!history.value.error?history.value:null;
 const rows=imported?.data??[];
 const archiveMetrics=rows.map(r=>r.metrics&&typeof r.metrics==="object"&&!Array.isArray(r.metrics)?r.metrics as Record<string,unknown>:{});
 return {
  windowDays:30,
  providerSnapshots:latest?{measuredPosts:latest.postsWithMetrics,lastSyncedAt:latest.lastSyncedAt,metrics:measurements(latest.latest,fields),note:"Latest loaded provider snapshots dated within 30 days; not period gains or deduplicated audience reach."}:null,
  importedPosts:imported?{totalRecords:imported.count,loadedRecords:rows.length,lastSyncedAt:rows.map(r=>r.synced_at).filter((v):v is string=>typeof v==="string").sort().at(-1)??null,metrics:measurements(archiveMetrics,["likes","comments","shares","views"]),note:"Posts published within 30 days, latest available imported values; up to 1000 records."}:null,
  note:"Sources may overlap. Do not add them together. Null means unavailable, not zero. Brand knowledge and performance are separate; no new sync initiated."
 };
}
