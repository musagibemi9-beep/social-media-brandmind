import {NextResponse} from "next/server";
import {createClient} from "@/lib/supabase/server";
import {getActiveWorkspace,listMyWorkspacesAndBrands} from "@/lib/workspaces/workspace-service";

export const runtime="nodejs";
export async function POST(request:Request){
  try{
    const db=await createClient();
    const {data:auth,error:authError}=await db.auth.getClaims();
    if(authError||!auth?.claims?.sub)return NextResponse.json({error:"Authentication required."},{status:401});
    const body=await request.json().catch(()=>null) as Record<string,unknown>|null;
    const occurrenceId=typeof body?.occurrenceId==="string"?body.occurrenceId:"";
    if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(occurrenceId))
      return NextResponse.json({error:"A valid occurrence ID is required."},{status:400});

    const workspace=await getActiveWorkspace(await listMyWorkspacesAndBrands());
    if(!workspace)return NextResponse.json({error:"Workspace not found."},{status:403});
    const brandIds=new Set(workspace.brands.map(brand=>brand.id));
    const {data:row,error:lookupError}=await db.from("recurring_draft_occurrences")
      .select("id,campaign_id,recurring_campaigns(brand_id,status)")
      .eq("id",occurrenceId).maybeSingle();
    if(lookupError)throw lookupError;
    const campaign=Array.isArray(row?.recurring_campaigns)?row?.recurring_campaigns[0]:row?.recurring_campaigns;
    if(!row||!campaign||!brandIds.has(campaign.brand_id))
      return NextResponse.json({error:"Occurrence not found in your workspace."},{status:404});

    const {data,error}=await db.rpc("prepare_recurring_occurrence_draft",{p_occurrence_id:occurrenceId});
    if(error){
      if(error.code==="23505")return NextResponse.json({
        error:"Another preparation completed at the same time. Refresh this campaign to see the draft.",
        code:"ALREADY_PREPARED"
      },{status:409});
      // Do not reflect raw SQL/RLS errors into user content.
      return NextResponse.json({error:"Could not prepare this draft. Confirm the campaign is active and the date is in the future."},{status:409});
    }
    return NextResponse.json({contentId:data,status:"draft",
      message:"Editable content draft prepared. No publishing destination was scheduled."});
  }catch{
    return NextResponse.json({error:"Could not prepare this recurring draft."},{status:500});
  }
}
