import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { validatePublishingPreflight } from "@/lib/social/publishing-preflight";
import { inspectMediaForPlatform } from "@/lib/media/media-readiness";

export const runtime = "nodejs";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

// Read-only: inspects the signed-in user's existing content and only fetches
// small byte ranges from BrandMind's exact public Supabase media bucket host.
// It never tests social credentials or dispatches a provider publication.
export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: claims, error: claimsError } = await supabase.auth.getClaims();
  if (claimsError || !claims?.claims?.sub) {
    return NextResponse.json({ error:"Authentication required." },{status:401});
  }
  let body: {contentId?:string; socialAccountIds?:string[]};
  try { body = await request.json(); }
  catch { return NextResponse.json({error:"Invalid request body."},{status:400}); }
  const contentId = typeof body.contentId==="string" ? body.contentId.trim() : "";
  if (!UUID.test(contentId)) return NextResponse.json({error:"A saved content ID is required."},{status:400});

  const {data:content,error:contentError}=await supabase.from("content_items")
    .select("id,brand_id,title,caption,media_urls")
    .eq("id",contentId).maybeSingle();
  if (contentError||!content) return NextResponse.json({error:"Content not found in your workspace."},{status:404});
  const mediaUrls=Array.isArray(content.media_urls)
    ? content.media_urls.filter((item):item is string=>typeof item==="string") : [];
  if (mediaUrls.length>20) return NextResponse.json({error:"Check at most 20 media files per post."},{status:400});

  const ids = Array.isArray(body.socialAccountIds)
    ? [...new Set(body.socialAccountIds.filter((id):id is string=>typeof id==="string"&&UUID.test(id)))] : [];
  if (ids.length>30) return NextResponse.json({error:"Select no more than 30 accounts."},{status:400});
  if (Array.isArray(body.socialAccountIds)&&ids.length!==new Set(body.socialAccountIds).size) {
    return NextResponse.json({error:"One or more account IDs are invalid."},{status:400});
  }

  let query=supabase.from("social_accounts")
    .select("id,brand_id,platform,status,metadata")
    .eq("brand_id",content.brand_id).eq("status","connected").limit(40);
  if(ids.length) query=query.in("id",ids);
  const {data:accounts,error:accountError}=await query;
  if (accountError) return NextResponse.json({error:"Unable to read connected destinations."},{status:500});
  const active=(accounts??[]).filter(a=>
    !(a.metadata&&typeof a.metadata==="object"&&!Array.isArray(a.metadata)&&a.metadata.brandmindArchived===true)
  );
  if(ids.length&&active.length!==ids.length) {
    return NextResponse.json({error:"Some selected accounts are no longer connected to this brand."},{status:409});
  }
  const platforms=[...new Set(active.map(a=>a.platform))];
  const results=await Promise.all(platforms.map(async platform=>{
    const preflight=validatePublishingPreflight({
      platform,caption:content.caption??"",mediaUrls,
    });
    if(!preflight.valid) return {
      platform,status:"blocked" as const,
      ready:0,blocked:1,unverified:0,
      items:[{index:0,status:"blocked" as const,code:preflight.code,
        message:preflight.message,kind:null,byteLength:null}],
    };
    return inspectMediaForPlatform({platform,mediaUrls});
  }));
  return NextResponse.json({
    contentId:content.id,
    title:content.title,
    mediaCount:mediaUrls.length,
    accountCount:active.length,
    platforms:results,
    certification:"This checks stored media readiness only; it does not certify social posting permissions.",
    checkedAt:new Date().toISOString(),
  },{headers:{"Cache-Control":"no-store"}});
}
