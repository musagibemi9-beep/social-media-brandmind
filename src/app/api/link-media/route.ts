import {NextResponse} from "next/server";
import {createClient} from "@/lib/supabase/server";
import {fetchPublicImportResource,isDiscoveryWebUrl} from "@/lib/brand/public-discovery-http";
import {extractPageSignals} from "@/lib/brand/brand-discovery";
import {linkImageCandidates} from "@/lib/brand/link-image-candidates";
import {sniffMediaSignature} from "@/lib/media/media-readiness";
import {readImageDimensions} from "@/lib/media/image-dimensions";
export const runtime="nodejs";
export const maxDuration=60;
const json=(value:unknown,status=200)=>NextResponse.json(value,{status,headers:{"Cache-Control":"no-store"}});
const signatures:Record<string,string>={jpeg:"image/jpeg",png:"image/png",webp:"image/webp"};
function publicUrl(raw:unknown,base?:URL){
 if(typeof raw!=="string"||raw.length>2048)return null;
 try{const u=new URL(raw,base);u.hash="";return isDiscoveryWebUrl(u)&&u.protocol==="https:"?u:null;}catch{return null;}
}
let activeImports=0,lastImportStarted=0;
// Pilot safeguards are per runtime instance, not a durable commercial quota.
export async function POST(request:Request){
 let reserved=false;
 try{
  const supabase=await createClient();const {data:claims,error}=await supabase.auth.getClaims();
  if(error||!claims?.claims?.sub)return json({error:"Sign in first."},401);
  if(!request.body)return json({error:"Missing link."},400);
  const reader=request.body.getReader();const decoder=new TextDecoder();let raw="",size=0;
  try{while(true){const chunk=await reader.read();if(chunk.done)break;size+=chunk.value.byteLength;if(size>4096){await reader.cancel();return json({error:"Link request too large."},413);}raw+=decoder.decode(chunk.value,{stream:true});}raw+=decoder.decode();}finally{reader.releaseLock();}
  const body=JSON.parse(raw);
  if(typeof body?.brandId!=="string"||body.brandId.length>80)return json({error:"Select a brand."},400);
  const {data:brand,error:brandError}=await supabase.from("brands").select("id,workspace_id,status").eq("id",body.brandId).maybeSingle();
  if(brandError||!brand||brand.status==="archived")return json({error:"Brand unavailable."},404);
  const approvedWorkspaces=(process.env.ARSTAR_LINK_IMPORT_WORKSPACE_ID??"").split(",").map(value=>value.trim()).filter(Boolean);
  if(process.env.ARSTAR_LINK_IMPORT_PILOT!=="true"||!approvedWorkspaces.includes(brand.workspace_id)||process.env.ARSTAR_LINK_IMPORT_OPERATOR_ID!==claims.claims.sub)return json({error:"Link image import is not enabled for this workspace yet."},503);
  const url=publicUrl(body.url);if(!url)return json({error:"Use a public HTTPS website or image link."},400);
  if(activeImports>0||Date.now()-lastImportStarted<3000)return json({error:"An image search is already running or recently completed. Try again shortly."},429);
  activeImports++;lastImportStarted=Date.now();reserved=true;
  const source=await fetchPublicImportResource(url,1);if(!source)return json({error:"This link is unavailable, private or unsupported."},422);
  let title="",description="";
  let resources:(typeof source|null)[]=[source];
  if(source.mime==="text/html"){
   const html=source.bytes.toString("utf8"),signals=extractPageSignals(html,source.url.href);
   title=String(signals.title||signals.metadata["og:title"]||"").slice(0,180);description=String(signals.description||signals.metadata["og:description"]||"").slice(0,400);
   const candidates=linkImageCandidates(html,source.url,3).filter(u=>publicUrl(u.href)!==null);
   resources=await Promise.all(candidates.map(candidate=>fetchPublicImportResource(candidate,1)));
  }
  const images:{mime:string;name:string;data:string;width:number;height:number}[]=[];
  let remaining=2_400_000;
  for(const image of resources){
   if(!image||image.bytes.length>remaining)continue;
   const signature=sniffMediaSignature(new Uint8Array(image.bytes.subarray(0,8192)));
   if(!signatures[signature]||signatures[signature]!==image.mime)continue;
   const dims=readImageDimensions(new Uint8Array(image.bytes.subarray(0,8192)),signature as "jpeg"|"png"|"webp");
   if(!dims||dims.width*dims.height>36_000_000||dims.width<100||dims.height<100)continue;
   remaining-=image.bytes.length;
   const extension=signature==="jpeg"?"jpg":signature;
   images.push({mime:image.mime,name:"link-image-"+(images.length+1)+"."+extension,data:"data:"+image.mime+";base64,"+image.bytes.toString("base64"),width:dims.width,height:dims.height});
  }
  return json({title,description,images});
 }catch{return json({error:"Unable to read the link."},422);}finally{if(reserved)activeImports--;}
}
