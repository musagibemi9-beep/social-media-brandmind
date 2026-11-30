import { createClient } from "@/lib/supabase/server";
import { listMyWorkspacesAndBrands, getActiveWorkspace } from "@/lib/workspaces/workspace-service";
import ContentStudio from "./studio";
import {adobeExpressConfig} from "@/lib/integrations/adobe-express-config";
import {canvaConfig} from "@/lib/integrations/canva-config";
import {drivePickerConfig} from "@/lib/integrations/drive-picker-config";
import {dropboxPickerConfig} from "@/lib/integrations/dropbox-picker-config";
import {oneDrivePickerConfig} from "@/lib/integrations/onedrive-config";
import Link from "next/link";
import {POST_TEMPLATES,findHubIdea,publicSourceUrl} from "@/lib/content/create-hub";
import {loadProviderCapabilityMap} from "@/lib/social/provider-capabilities-server";
import type {BestTimeRow} from "@/lib/growth/growth-validation";

export default async function ContentStudioPage({searchParams}:{searchParams:Promise<{brandId?:string;contentId?:string;duplicateFrom?:string;templateId?:string;boardId?:string;ideaId?:string;arstarIdeaId?:string;findingId?:string;goal?:string;importProvider?:string;openPicker?:string}>}) {
  const params=await searchParams;
  const supabase = await createClient();
  const workspaces = await listMyWorkspacesAndBrands();
  const activeWorkspace = params.brandId ? workspaces.find(workspace=>workspace.brands.some(brand=>brand.id===params.brandId&&brand.status!=="archived")) : await getActiveWorkspace(workspaces);
  if(params.brandId&&!activeWorkspace) return <section className="bm-oh-panel p-5"><h1>Brand unavailable</h1><p>Select an available brand before creating content.</p><Link href="/dashboard/brands">Choose brand</Link></section>;
  const brands = (activeWorkspace?.brands ?? []).filter(brand=>brand.status!=="archived").map((brand) => ({ id: brand.id, name: brand.name, websiteUrl: brand.website_url }));
  const brandIds = brands.map((brand) => brand.id);
  const [{ data: rawAccounts }, { data: bestTimesRows }, providerCapabilities] = await Promise.all([
    brandIds.length
      ? supabase.from("social_accounts").select("id,brand_id,platform,account_name,username,status,provider_account_id,token_expires_at,refresh_token_encrypted,refresh_token_expires_at,metadata").in("brand_id", brandIds).eq("status", "connected").order("created_at", { ascending: false })
      : Promise.resolve({ data: [] }),
    brandIds.length
      ? supabase.from("arstar_best_times").select("brand_id,platform,dow,hour,published_posts").in("brand_id", brandIds).order("published_posts", { ascending: false }).limit(30)
      : Promise.resolve({ data: [] }),
    loadProviderCapabilityMap(),
  ]);
  const accounts = (rawAccounts ?? []).filter((account) => {
    const meta = account.metadata && typeof account.metadata === "object" && !Array.isArray(account.metadata)
      ? (account.metadata as Record<string, unknown>)
      : null;
    return meta?.brandmindArchived !== true;
  });
  let initialCopy:{title:string;caption:string;sourceUrl?:string}|undefined;
  let resolvedBrandId=params.brandId;
  if(!params.contentId&&!params.duplicateFrom&&(params.templateId||params.ideaId||params.arstarIdeaId||params.findingId)){
    if(params.templateId){const t=POST_TEMPLATES.find(t=>t.id===params.templateId);if(t)initialCopy={title:t.name,caption:t.body};}
    else if(params.arstarIdeaId&&brandIds.length){
      const {data,error}=await supabase.from("arstar_ideas").select("id,brand_id,title,body").eq("id",params.arstarIdeaId).in("brand_id",params.brandId?[params.brandId]:brandIds).maybeSingle();
      if(!error&&data){
        resolvedBrandId=data.brand_id;
        initialCopy={title:String(data.title??"").slice(0,180),caption:String(data.body??data.title??"")};
      }
    }
    else if(params.ideaId&&params.boardId&&activeWorkspace){const {data,error}=await supabase.from("planning_workspace_canvas_states").select("boards").eq("workspace_id",activeWorkspace.id).maybeSingle();const idea=error?null:findHubIdea(data?.boards,params.boardId,params.ideaId);if(idea)initialCopy={title:idea.title,caption:idea.body};}
    else if(params.findingId&&brandIds.length){const {data,error}=await supabase.from("brand_discovery_findings").select("title,content,source_url").eq("id",params.findingId).in("brand_id",params.brandId?[params.brandId]:brandIds).eq("review_status","approved").eq("finding_type","page").maybeSingle();if(!error&&data){const url=publicSourceUrl(data.source_url);initialCopy={title:String(data.title??"Website source").slice(0,180),caption:[String(data.title??"").slice(0,180),String(data.content??"").slice(0,520),url?"Read more: "+url:""].filter(Boolean).join("\n\n"),sourceUrl:url??undefined};}}
    if(!initialCopy||!brands.length)return <section className="bm-oh-panel p-5"><h1>Source unavailable</h1><p>Select an available brand and source before creating a post.</p><Link href="/dashboard/create">Back to Create</Link></section>;
  }
  if(!initialCopy&&params.goal){
    const cleanGoal=params.goal.trim().slice(0,500);
    if(cleanGoal)initialCopy={title:cleanGoal.slice(0,140),caption:cleanGoal};
  }
  const initialProvider=["drive","dropbox","onedrive","canva","adobe"].includes(params.importProvider??"")?params.importProvider:undefined;
  return <ContentStudio adobeConfig={adobeExpressConfig(activeWorkspace?.id)} canvaAvailable={Boolean(canvaConfig(activeWorkspace?.id))} autoOpenDrive={params.openPicker==="1"&&initialProvider==="drive"} initialProvider={initialProvider} key={[resolvedBrandId,params.contentId,params.duplicateFrom,params.templateId,params.boardId,params.ideaId,params.arstarIdeaId,params.findingId,params.goal,initialProvider,activeWorkspace?.id].join(":")} initialCopy={initialCopy} initialArstarIdeaId={params.arstarIdeaId} initialBrandId={resolvedBrandId} bestTimeSlots={(bestTimesRows??[]) as BestTimeRow[]} providerCapabilities={providerCapabilities} driveConfig={drivePickerConfig(activeWorkspace?.id)} dropboxConfig={dropboxPickerConfig(activeWorkspace?.id)} oneDriveConfig={oneDrivePickerConfig(activeWorkspace?.id)} brands={brands} accounts={(accounts??[]).filter(account=>!(account.metadata&&typeof account.metadata==="object"&&!Array.isArray(account.metadata)&&(account.metadata as Record<string,unknown>).brandmindArchived===true))} youtubePublishingEnabled={process.env.YOUTUBE_PUBLISHING_ENABLED === "true"} />;
}
